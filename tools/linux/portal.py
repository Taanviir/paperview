# A stand-in for the desktop's portal: answers dialogs, and logs what's asked in WORK/portal.txt. PICK is the file a dialog for
# opening gives, and SCHEME is 1 for dark and 2 for light.
import os
from gi.repository import Gio,GLib
R=os.environ['WORK']; log=open(R+'/portal.txt','w',buffering=1)
X='''<node><interface name="org.freedesktop.portal.FileChooser"><method name="OpenFile"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/><arg type="o" direction="out"/></method><method name="SaveFile"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/><arg type="o" direction="out"/></method></interface>
<interface name="org.freedesktop.portal.Settings"><method name="Read"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="out"/></method></interface>
<interface name="org.freedesktop.portal.OpenURI"><method name="OpenURI"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/><arg type="o" direction="out"/></method><method name="OpenFile"><arg type="s" direction="in"/><arg type="h" direction="in"/><arg type="a{sv}" direction="in"/><arg type="o" direction="out"/></method></interface>
<interface name="org.freedesktop.portal.Print"><method name="PreparePrint"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/><arg type="a{sv}" direction="in"/><arg type="a{sv}" direction="in"/><arg type="o" direction="out"/></method><method name="Print"><arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="h" direction="in"/><arg type="a{sv}" direction="in"/><arg type="o" direction="out"/></method></interface></node>'''
n=[0]
def call(c,who,path,iface,m,a,inv):
    v=a.unpack(); log.write(f'{iface.split(".")[-1]}.{m} {v}\n')
    if m=='Read': inv.return_value(GLib.Variant('(v)',(GLib.Variant('v',GLib.Variant('u',int(os.environ.get('SCHEME','1')))),))); return
    n[0]+=1; o=v[-1] if isinstance(v[-1],dict) else {}
    h='/org/freedesktop/portal/desktop/request/'+who[1:].replace('.','_')+'/'+o.get('handle_token','t%d'%n[0])
    res={}
    if m=='OpenFile' and 'FileChooser' in iface: res={'uris':GLib.Variant('as',['file://'+os.environ.get('PICK',R+'/pick.png')])}
    if m=='SaveFile': res={'uris':GLib.Variant('as',['file://'+R+'/out/'+o['current_name'].replace(' ','%20')])}
    if m=='PreparePrint': res={'token':GLib.Variant('u',7)}
    if m=='Print':
        fd=inv.get_message().get_unix_fd_list().get(v[2]); d=b''
        while (b:=os.read(fd,1<<20)): d+=b
        open(R+'/out/printed.pdf','wb').write(d); log.write(f'printed {len(d)}\n')
    inv.return_value(GLib.Variant('(o)',(h,)))
    GLib.timeout_add(300,lambda:c.emit_signal(who,h,'org.freedesktop.portal.Request','Response',GLib.Variant('(ua{sv})',(0,res))) and False)
def ready(c,_):
    for i in Gio.DBusNodeInfo.new_for_xml(X).interfaces: c.register_object('/org/freedesktop/portal/desktop',i,call,None,None)
Gio.bus_own_name(Gio.BusType.SESSION,'org.freedesktop.portal.Desktop',0,ready,None,None); GLib.MainLoop().run()
