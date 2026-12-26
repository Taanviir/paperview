// Quick look: Space on a file in File Explorer, or on the desktop, shows it in Paperview. This small
// program stays running for it, so that Paperview doesn't have to.
//
// It never sees what's typed. It asks Windows for the Space key only while a list of files has the
// focus, and gives it back when anything else does: a name being changed, the search box, another program.
//
// Started as: "Paperview Quick Look.exe" <Paperview.exe> <look.json>. The second is where the
// open Paperview writes the name of the pipe it listens on.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Paperview Quick Look")]
[assembly: AssemblyProduct("Paperview")]

class Look : Form {
  const int SPACE = 1, ESCAPE = 2, WM_HOTKEY = 0x312, NOREPEAT = 0x4000;
  const uint FOREGROUND = 3, MENU_START = 4, MENU_POPUP_END = 7, FOCUS = 0x8005, SELECTION = 0x8006, SELECTION_WITHIN = 0x8009;

  delegate void WinEvent(IntPtr hook, uint what, IntPtr window, int obj, int child, uint thread, uint time);
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint from, uint to, IntPtr module, WinEvent call, uint process, uint thread, uint flags);
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr window, int id);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
  [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr window);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string kind, string title);
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref ThreadInfo info);
  [DllImport("kernel32.dll")] static extern bool GetNamedPipeServerProcessId(Microsoft.Win32.SafeHandles.SafePipeHandle pipe, out uint process);
  [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, IntPtr extra);
  [StructLayout(LayoutKind.Sequential)] struct ThreadInfo {
    public int size, flags;
    public IntPtr active, focus, capture, menuOwner, moveSize, caret;
    public int left, top, right, bottom;
  }

  [ComImport, Guid("6d5140c1-7436-11ce-8034-00aa006009fa"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IServiceProvider { [return: MarshalAs(UnmanagedType.IUnknown)] object QueryService(ref Guid service, ref Guid kind); }
  [ComImport, Guid("00000114-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IOleWindow { IntPtr GetWindow(); }
  static Guid TOP_BROWSER = new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837"), OLE_WINDOW = new Guid("00000114-0000-0000-C000-000000000046");

  readonly string paperview, link;
  readonly WinEvent onEvent;  // kept, or it would be collected while Windows still calls it
  readonly System.Windows.Forms.Timer settle = new System.Windows.Forms.Timer { Interval = 60 };
  readonly object writing = new object();
  bool has;                   // the Space key
  string shown;               // the file that shows, or null
  IntPtr from;                // the window it was picked in
  StreamWriter pipe;
  uint paperviewProcess;

  Look(string paperview, string link) {
    this.paperview = paperview;
    this.link = link;
    var handle = Handle;  // makes the window, which is never shown
    onEvent = OnEvent;
    SetWinEventHook(FOREGROUND, MENU_POPUP_END, IntPtr.Zero, onEvent, 0, 0, 2);
    SetWinEventHook(FOCUS, SELECTION_WITHIN, IntPtr.Zero, onEvent, 0, 0, 2);
    settle.Tick += delegate { settle.Stop(); Follow(); };
    Follow();
  }
  protected override void SetVisibleCore(bool value) { base.SetVisibleCore(false); }

  static string Kind(IntPtr window) {
    var name = new StringBuilder(64);
    return GetClassName(window, name, 64) > 0 ? name.ToString() : "";
  }
  static bool IsDesktop(IntPtr window) { var kind = Kind(window); return kind == "Progman" || kind == "WorkerW"; }

  // Whether a list of files in this window takes the keys: not a name being changed, nor a menu.
  static bool InFiles(IntPtr window) {
    if (Kind(window) != "CabinetWClass" && !IsDesktop(window)) return false;
    uint process;
    var info = new ThreadInfo { size = Marshal.SizeOf(typeof(ThreadInfo)) };
    if (!GetGUIThreadInfo(GetWindowThreadProcessId(window, out process), ref info) || (info.flags & 0x1E) != 0) return false;
    var kind = Kind(info.focus);
    return (kind == "DirectUIHWND" || kind == "SysListView32") && Kind(GetParent(info.focus)) == "SHELLDLL_DefView";
  }

  // The one file selected there, or null for none, several or a folder.
  static string Selected(IntPtr window) {
    try {
      dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application")), windows = shell.Windows(), view = null;
      if (IsDesktop(window)) {
        object none = null;
        int found;
        view = windows.FindWindowSW(ref none, ref none, 8, out found, 1);
      } else {
        // Each tab is a window of its own to it, with the same frame. The one in front comes first.
        var tab = FindWindowEx(window, IntPtr.Zero, "ShellTabWindowClass", null);
        for (int i = 0; i < windows.Count && view == null; i++) {
          dynamic one = windows.Item(i);
          if (one == null || new IntPtr((long)one.HWND) != window) continue;
          if (tab == IntPtr.Zero || ((IOleWindow)((IServiceProvider)one).QueryService(ref TOP_BROWSER, ref OLE_WINDOW)).GetWindow() == tab) view = one;
        }
      }
      dynamic items = view.Document.SelectedItems();
      if (items.Count != 1) return null;
      string path = items.Item(0).Path;
      return File.Exists(path) ? path : null;
    } catch (Exception) { return null; }  // the window closed meanwhile, or isn't a folder
  }

  void OnEvent(IntPtr hook, uint what, IntPtr window, int obj, int child, uint thread, uint time) {
    if (what < SELECTION) Follow();
    else if (shown != null) { settle.Stop(); settle.Start(); }  // many come for one press of a key
  }

  // Takes or gives back the keys, and shows the file selected now.
  void Follow() {
    var front = GetForegroundWindow();
    var inFiles = InFiles(front);
    if (inFiles != has) has = inFiles ? RegisterHotKey(Handle, SPACE, NOREPEAT, 0x20) : !UnregisterHotKey(Handle, SPACE);
    if (shown == null) return;
    uint process;
    GetWindowThreadProcessId(front, out process);
    if (process == paperviewProcess) { UnregisterHotKey(Handle, ESCAPE); return; }  // it has keys of its own
    if (front != from) { Hide(true); return; }
    if (inFiles) RegisterHotKey(Handle, ESCAPE, NOREPEAT, 0x1B);
    else UnregisterHotKey(Handle, ESCAPE);
    var file = inFiles ? Selected(front) : null;
    if (file != null && file != shown) Say("show\t" + (shown = file));
  }

  protected override void WndProc(ref Message m) {
    if (m.Msg != WM_HOTKEY) { base.WndProc(ref m); return; }
    if (shown != null) { Hide(true); return; }
    from = GetForegroundWindow();
    var file = Selected(from);
    if (file == null) {
      // Nothing to show: File Explorer gets its key.
      UnregisterHotKey(Handle, SPACE);
      keybd_event(0x20, 0, 0, IntPtr.Zero);
      keybd_event(0x20, 0, 2, IntPtr.Zero);
      BeginInvoke((Action)delegate { has = false; Follow(); });
      return;
    }
    shown = file;
    RegisterHotKey(Handle, ESCAPE, NOREPEAT, 0x1B);
    Say("show\t" + file);
  }

  void Hide(bool tell) {
    shown = null;
    UnregisterHotKey(Handle, ESCAPE);
    if (tell) Say("hide");
  }

  // ---------- Paperview ----------

  string waiting;  // what to say once Paperview is there. Only the last counts.
  bool starting;
  void Say(string what) {
    lock (writing) {
      if (pipe != null) {
        try { pipe.WriteLine(what); return; } catch (IOException) { pipe = null; }
      }
      waiting = what;
      if (starting) return;
      starting = true;
    }
    if (what == "hide") { starting = false; return; }
    ThreadPool.QueueUserWorkItem(delegate { Connect(); });
  }
  void Connect() {
    try {
      var stream = Reach();
      if (stream == null) {
        if (!File.Exists(paperview)) { BeginInvoke((Action)Uninstalled); return; }
        Process.Start(new ProcessStartInfo(paperview, "--quick-look") { UseShellExecute = false });
        for (int i = 0; i < 200 && stream == null; i++) { Thread.Sleep(50); stream = Reach(); }
      }
      if (stream == null) { BeginInvoke((Action)delegate { Hide(false); }); return; }
      var reader = new StreamReader(stream, Encoding.UTF8);
      paperviewProcess = uint.Parse(reader.ReadLine());
      lock (writing) {
        pipe = new StreamWriter(stream, new UTF8Encoding(false)) { AutoFlush = true };
        starting = false;
        pipe.WriteLine(waiting);
      }
      // It says when the user closed the window there.
      while (reader.ReadLine() != null) BeginInvoke((Action)delegate { Hide(false); });
    } catch (Exception) {
    } finally {
      lock (writing) { pipe = null; starting = false; }
      BeginInvoke((Action)delegate { Hide(false); });
    }
  }
  Stream Reach() {
    try {
      string pipe;
      // Shared, so that Paperview can write it meanwhile.
      using (var file = new StreamReader(new FileStream(link, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))) pipe = file.ReadToEnd().Trim();
      var stream = new NamedPipeClientStream(".", pipe, PipeDirection.InOut, PipeOptions.Asynchronous);
      stream.Connect(200);
      // Only Paperview is told which files are looked at.
      uint process;
      if (GetNamedPipeServerProcessId(stream.SafePipeHandle, out process) && string.Equals(Process.GetProcessById((int)process).MainModule.FileName, paperview, StringComparison.OrdinalIgnoreCase)) return stream;
      stream.Dispose();
      return null;
    } catch (Exception) { return null; }
  }

  // Paperview was removed. This goes too, and doesn't start with Windows again.
  void Uninstalled() {
    using (var run = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", true)) run.DeleteValue("Paperview Quick Look", false);
    Application.Exit();
  }

  [STAThread] static void Main(string[] args) {
    bool first;
    using (new Mutex(true, "Paperview Quick Look", out first)) if (first) Application.Run(new Look(args[0], args[1]));
  }
}
