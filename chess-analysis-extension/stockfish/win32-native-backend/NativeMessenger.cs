// Windows .NET Framework console host. stdout is reserved for native messaging frames.
using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Diagnostics;
using System.Threading;

class NativeMessenger {
    const string Origin = "chrome-extension://kkpbnjoeogfijjaoeaalbcflhclcgdgm/";
    static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
    static readonly BinaryWriter Output = new BinaryWriter(Console.OpenStandardOutput());
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 65536, RecursionLimit = 8 };
    static volatile bool closing;
    public class Request { public string command {get;set;} }

    // Only the worker's bounded analysis commands may reach the engine.
    static bool Allowed(string cmd) {
        if (String.IsNullOrEmpty(cmd) || cmd.Length > 8192 || cmd.IndexOfAny(new[]{'\n','\r','\0'}) >= 0) return false;
        switch(cmd) {
            case "uci": case "isready": case "ucinewgame": case "stop": case "go infinite":
            case "setoption name UCI_ShowWDL value true":
            case "setoption name UCI_LimitStrength value false":
            case "setoption name Skill Level value 20": return true;
        }
        if (Regex.IsMatch(cmd, @"^go depth ([1-9]|[1-3][0-9]|40)$")) return true;
        Match m = Regex.Match(cmd, @"^setoption name (Hash|Threads|MultiPV) value ([1-9][0-9]{0,3})$");
        if (m.Success) {
            int value = Int32.Parse(m.Groups[2].Value);
            return value <= (m.Groups[1].Value=="Hash" ? 1024 : m.Groups[1].Value=="Threads" ? 32 : 5);
        }
        return Regex.IsMatch(cmd, @"^position fen ([prnbqkPRNBQK1-8]{1,8}/){7}[prnbqkPRNBQK1-8]{1,8} [wb] (-|[KQkq]{1,4}) (-|[a-h][36]) [0-9]{1,5} [1-9][0-9]{0,4}( moves( [a-h][1-8][a-h][1-8][qrbn]?)+)?$");
    }

    static void Send(object message) {
        lock(Output) {
            byte[] data = Utf8.GetBytes(new JavaScriptSerializer().Serialize(message));
            if (data.Length > 1048576) throw new InvalidDataException("Oversize engine line");
            Output.Write(data.Length);
            Output.Write(data);
            Output.Flush();
        }
    }

    static int Main(string[] args) {
        if (args.Length == 0 || args[0] != Origin) return 2;
        using (var engine = new Process()) {
            string dir = AppDomain.CurrentDomain.BaseDirectory;
            engine.StartInfo = new ProcessStartInfo(Path.Combine(dir, "stockfish.exe")) {
                WorkingDirectory=dir, UseShellExecute=false, CreateNoWindow=true,
                RedirectStandardInput=true, RedirectStandardOutput=true, RedirectStandardError=true
            };
            try {
                engine.Start();
                engine.StandardInput.AutoFlush = true;
                engine.ErrorDataReceived += (s,e) => { if (e.Data!=null) Console.Error.WriteLine(e.Data); };
                engine.BeginErrorReadLine();
                // Read continuously, even while the next browser frame is incomplete.
                var pump = new Thread(() => {
                    try {
                        string line;
                        while ((line=engine.StandardOutput.ReadLine())!=null) {
                            if (line.StartsWith("info depth ") && !line.Contains(" score ")) continue;
                            Send(new {line=line});
                        }
                        if (!closing) {
                            Send(new {error="Stockfish stopped unexpectedly"});
                            Environment.Exit(3);
                        }
                    } catch (Exception) {
                        if (!closing) {
                            try { engine.Kill(); } catch {}
                            Environment.Exit(4);
                        }
                    }
                });
                pump.IsBackground = true;
                pump.Start();
                var input = new BinaryReader(Console.OpenStandardInput());
                var parser = Json;
                while (true) {
                    int length = input.ReadInt32();
                    if (length <= 0 || length > 65536) throw new InvalidDataException("Invalid message length");
                    byte[] data = input.ReadBytes(length);
                    if (data.Length != length) throw new EndOfStreamException();
                    Request req = parser.Deserialize<Request>(Utf8.GetString(data));
                    if (req==null || !Allowed(req.command)) {
                        Send(new {error="Invalid analysis command"});
                        continue;
                    }
                    engine.StandardInput.WriteLine(req.command);
                }
            } catch (EndOfStreamException) { return 0; }
              catch (Exception ex) {
                try { Send(new {error=ex.Message}); } catch {}
                return 1;
            } finally {
                closing = true;
                try {
                    if (!engine.HasExited) {
                        engine.StandardInput.WriteLine("stop");
                        engine.StandardInput.WriteLine("quit");
                        if (!engine.WaitForExit(1500)) engine.Kill();
                    }
                } catch { try { engine.Kill(); } catch {} }
            }
        }
    }
}
