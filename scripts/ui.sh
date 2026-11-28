#!/usr/bin/env bash
# Telefondaki ekranın metinlerini ve dokunma koordinatlarını listeler (adb + uiautomator).
# Çıktı: "x,y<TAB>metin|erişilebilirlik etiketi". Kullanım: bash scripts/ui.sh
adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
adb shell cat /sdcard/ui.xml | python3 -c '
import sys,re
x=sys.stdin.read()
for m in re.finditer(r"<node [^>]*>",x):
  n=m.group(0)
  tm=re.search(r"text=\"([^\"]*)\"",n); dm=re.search(r"content-desc=\"([^\"]*)\"",n); t=tm.group(1) if tm else ""; d=dm.group(1) if dm else ""
  b=re.search(r"bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"",n)
  if (t or d) and b:
    x1,y1,x2,y2=map(int,b.groups()); print(f"{(x1+x2)//2},{(y1+y2)//2}\t{t}|{d}")
'
