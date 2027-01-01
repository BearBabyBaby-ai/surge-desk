param([int]$w,[int]$h)
Add-Type @'
using System;using System.Runtime.InteropServices;
public class R{[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]public struct M{[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string a;public short b,c,size,d;public int fields;public int x,y,o,fo;public short e,f,g,i,j;[MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)]public string k;public short l;public int bpp,w,h,fl,fr,i1,i2,i3,i4,i5,i6,i7,i8;}
[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int EnumDisplaySettingsW(string n,int m,ref M d);[DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int ChangeDisplaySettingsW(ref M d,int f);
public static string Set(int w,int h){M d=new M();d.size=(short)Marshal.SizeOf(typeof(M));var s="";int n=0;while(EnumDisplaySettingsW(null,n++,ref d)!=0)s+=d.w+"x"+d.h+" ";EnumDisplaySettingsW(null,-1,ref d);var was=d.w+"x"+d.h;d.w=w;d.h=h;d.fields=0x180000;int r=ChangeDisplaySettingsW(ref d,1);return was+" -> "+w+"x"+h+" r="+r+" modes "+s;}}
'@
[R]::Set($w,$h)
