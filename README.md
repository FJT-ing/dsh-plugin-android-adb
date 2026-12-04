# dsh-plugin-android-adb

閫氳繃 Android ADB 鍦?DSH 鍐呮搷浣滄墜鏈猴紝骞跺湪 DSH 鍙充晶鏍忔彁渚涖€屾墜鏈哄伐浣滃彴銆嶃€?
## 褰撳墠鐘舵€?
- 鎻掍欢鐗堟湰锛?.1.4
- 宸插畨瑁呭埌 DSH Web profile锛坄D:\DSH\home\profiles\web`锛?- Host 宸ュ叿锛?4 涓?`phone_*` 宸ュ叿
- 宸ヤ綔鍙帮細浼氳瘽杈撳叆妗嗕笅鏂广€屾墜鏈哄伐浣滃彴銆嶆寜閽?鈫?鍙充晶鏍?- ADB锛歚D:\DSH\work\platform-tools\adb.exe`锛?.0.41 / 37.0.3锛?- 宸茶繛鎺ョ湡鏈猴細鑽ｈ€€ 400锛坄DNN_AN00`锛夛紝USB 涓庢棤绾?ADB 鍧囧彲鐢?- 宸茬鍒扮楠岃瘉锛歚phone_devices`銆乣phone_screenshot`銆乣phone_key home`銆乣phone_ui`銆乣phone_tap`銆乣phone_swipe`銆乣phone_text`銆佸伐浣滃彴瀹炴椂鐢婚潰涓庢棤绾胯繛鎺?- 鑷姩閲嶈繛锛氬伐浣滃彴銆岃嚜鍔ㄨ繛鎺?/ 寮€鍚嚜鍔ㄩ噸杩炪€嶏紝鎴栧伐鍏?`phone_auto_connect`

## 杩炴帴鎵嬫満

### USB

1. 鎵嬫満鎵撳紑寮€鍙戣€呴€夐」鍜屻€孶SB 璋冭瘯銆嶃€?2. 鏁版嵁绾胯繛鎺ョ數鑴戙€?3. 鎵嬫満涓婄偣銆屽厑璁?USB 璋冭瘯銆嶃€?4. 鍦?DSH 閲岃皟鐢?`phone_devices`锛屾垨鍦ㄥ伐浣滃彴鐐广€屽埛鏂般€嶃€?
### 鏃犵嚎 ADB锛圓ndroid 11+锛?
鎵嬫満锛氬紑鍙戣€呴€夐」 鈫?鏃犵嚎璋冭瘯 鈫掋€屼娇鐢ㄩ厤瀵圭爜閰嶅璁惧銆嶃€?
1. `phone_pair`锛氬～鎵嬫満鏄剧ず鐨?IP銆?*閰嶅绔彛**銆? 浣嶉厤瀵圭爜銆?2. `phone_connect`锛氬～鎵嬫満銆屾棤绾胯皟璇曘€嶄富椤甸潰鏄剧ず鐨?IP 鍜?*杩炴帴绔彛**銆?   - 閰嶅绔彛鍜岃繛鎺ョ鍙ｄ笉鏄悓涓€涓紝杩炴帴绔彛涓嶈鐓ф妱閰嶅绔彛銆?3. 鎴愬姛鍚?`phone_devices` 浼氬垪鍑?`192.168.x.x:绔彛`銆?
濡傛灉鎵嬫満鏄?USB 宸茶繛鎺ョ姸鎬侊紝涔熷彲浠ョ洿鎺?`phone_usb_wireless`锛氭彃浠朵細鍦ㄦ墜鏈轰笂鎵ц `adb tcpip 5555`锛屽啀杩炴帴 Wi-Fi 鍦板潃锛屼箣鍚庡彲浠ユ嫈鎺夋暟鎹嚎銆?
### 鑷姩鏃犵嚎杩炴帴

鎵嬫満绔彧闇€鎵嬪姩瀹屾垚涓変欢浜嬶細鎵撳紑 Tailscale銆佹墦寮€寮€鍙戣€呴€夐」銆佹墦寮€銆屾棤绾胯皟璇曘€嶃€傞娆′娇鐢ㄨ繕闇€鍦ㄣ€屾棤绾胯皟璇?鈫?浣跨敤閰嶅鐮侀厤瀵硅澶囥€嶉噷閰嶅涓€娆★紙涔嬪悗涓嶅啀闇€瑕侀厤瀵圭爜锛夈€?
涔嬪悗鎻掍欢浼氾細

1. 浠?Tailscale 鐘舵€侀噷鎵惧埌鍦ㄧ嚎鐨?Android peer锛屾垨浣跨敤涓婃鎴愬姛鐨勪富鏈猴紱
2. 渚濇灏濊瘯 5555銆佷笂娆＄鍙ｃ€乣adb mdns services` 鍙戠幇鐨勭鍙ｏ紱
3. 杩炴帴鎴愬姛鍚庡鏋滅鍙ｄ笉鏄?5555锛岃嚜鍔ㄦ墽琛?`adb tcpip 5555` 骞舵敼鐢?5555锛?4. 宸ヤ綔鍙版墦寮€鏃舵瘡 15 绉掕嚜鍔ㄩ噸璇曪紱涔熷彲鐐广€岃嚜鍔ㄨ繛鎺ャ€嶇珛鍗虫壂鎻忋€?
濡傛灉銆屾棤绾胯皟璇曘€嶅叧闂紝鎻掍欢鏃犳硶杩滅▼鎶婂畠鎵撳紑锛堟病鏈?ADB 閫氶亾锛夛紱杩欐槸 Android 鐨勫畨鍏ㄩ檺鍒躲€傞娆￠厤瀵逛篃蹇呴』鐢辨墜鏈烘樉绀洪厤瀵圭爜銆?
## 宸ヤ綔鍙?
宸ヤ綔鍙伴粯璁や娇鐢?H.264 瀹炴椂娴侊細鎻掍欢閫氳繃 `adb exec-out screenrecord --output-format=h264` 鍙栨墜鏈哄睆骞曠紪鐮侊紝浜ょ粰鏈満 `ffmpeg` 杞垚 MJPEG锛屽啀浠?`multipart/x-mixed-replace` 鎺ㄧ粰 DSH 椤甸潰銆傚欢杩熷拰甯х巼鐢辨墜鏈虹紪鐮佸櫒銆乫fmpeg 瑙ｇ爜鍜岀綉缁滃叡鍚屽喅瀹氾紱姣旈€愬抚 `screencap` 娴佺晠寰楀銆?
渚濊禆鏈満 `ffmpeg`锛氶粯璁ゆ煡鎵?`D:\\DSH\\work\\ffmpeg`锛屼篃鍙敤鐜鍙橀噺 `FFMPEG_PATH` 鎸囧畾 `ffmpeg.exe`銆傛壘涓嶅埌鏃惰嚜鍔ㄩ€€鍥炲師鏉ョ殑 PNG 閫愬抚妯″紡锛屼笉浼氬鑷村伐浣滃彴涓嶅彲鐢ㄣ€?
浼氳瘽杈撳叆妗嗕笅鏂圭偣鍑汇€屾墜鏈哄伐浣滃彴銆嶏紝鍙充晶鏍忎細鏄剧ず锛?
- 璁惧涓嬫媺妗嗗拰杩炴帴鐘舵€?- 瀹炴椂鎵嬫満鐢婚潰锛堥粯璁ゆ瘡 0.3 绉掕姹備竴娆★紱鏈嶅姟绔崟椋炴姄甯у苟缂撳瓨 220ms锛屽彲銆屾殏鍋滃疄鏃躲€嶏級
- 銆屽埛鏂?/ 鎴睆 / 璇诲睆 / 杩斿洖 / Home銆嶆寜閽?- 鏃犵嚎鍦板潃杈撳叆妗嗕笌銆屾棤绾胯繛鎺?/ 鏂紑銆嶆寜閽紙鍦板潃浼氳浣忥級
- 銆岃嚜鍔ㄨ繛鎺?/ 寮€鍚嚜鍔ㄩ噸杩炪€嶆寜閽拰鑷姩杩炴帴鐘舵€?- 瀹炴椂鎵ц璁板綍锛堝伐鍏峰悕銆佽€楁椂銆佺姸鎬併€侀敊璇紱鍘嗗彶鏃犺澶囬敊璇彲鎶樺彔锛?- 褰撳墠 ADB 璺緞鍜岀増鏈?
宸ヤ綔鍙板彧璐熻矗灞曠ず鍜屽揩鎹锋搷浣滐紱澶嶆潅鎿嶄綔锛堟寜鏂囧瓧鐐瑰嚮銆佹粦鍔ㄣ€佽緭鍏ャ€佹墦寮€ App銆乻hell锛夐€氳繃浼氳瘽閲岀殑宸ュ叿瀹屾垚銆?
## 宸ュ叿

| 宸ュ叿 | 鐢ㄩ€?|
| --- | --- |
| `phone_devices` | 鍒楀嚭 USB / 鏃犵嚎璁惧 |
| `phone_pair` | Android 11+ 鏃犵嚎閰嶅 |
| `phone_connect` | 杩炴帴宸查厤瀵规棤绾胯澶?|
| `phone_auto_connect` | 鑷姩鍙戠幇骞惰繛鎺ユ棤绾?ADB锛屽繀瑕佹椂鎵鍙ｅ苟鍥哄畾鍒?5555 |
| `phone_usb_wireless` | USB 杞棤绾?ADB |
| `phone_disconnect` | 鏂紑鏃犵嚎璁惧 |
| `phone_ui` | 璇诲彇褰撳墠鐣岄潰鑺傜偣锛堟枃瀛椼€乮d銆佹弿杩般€佸潗鏍囷級 |
| `phone_screenshot` | 鎴浘骞朵綔涓哄浘鐗囪繑鍥炰細璇?|
| `phone_tap` | 鎸夊潗鏍囨垨鏂囧瓧/id/鎻忚堪鐐瑰嚮 |
| `phone_swipe` | 婊戝姩 |
| `phone_text` | 杈撳叆鏂囧瓧锛圓SCII锛涗腑鏂囪嚜鍔ㄥ垏鎹?ADBKeyboard 骞舵仮澶嶅師杈撳叆娉曪級 |
| `phone_key` | 杩斿洖 / Home / Enter / 闊抽噺绛夋寜閿?|
| `phone_open_app` | 鎸夊寘鍚嶅惎鍔?App |
| `phone_shell` | 鍘熷 adb shell锛堥珮绾ц皟璇曪級 |

## Windows 璇嗗埆涓嶅埌璁惧锛堣崳鑰€/鍗庝负锛?
鐜拌薄锛氳澶囩鐞嗗櫒閲岃兘鐪嬪埌 `ADB Interface`锛岄┍鍔ㄦ甯革紝浣?`adb devices` 涓€鐩存槸绌哄垪琛紝鎵嬫満涔熶笉寮规巿鏉冩銆?
鍘熷洜锛歐indows 娌℃湁鎶婅 ADB 鎺ュ彛娉ㄥ唽鍒?adb 鏌ヨ鐨?Google 璁惧鎺ュ彛 GUID `{f72fe0d4-cbcb-407d-8814-9ed673d0dd6b}`锛屾墍浠?adb 鐨?USB 鏋氫妇鐩存帴鐪嬩笉鍒拌澶囷紱涓嶆槸鏁版嵁绾裤€侀┍鍔ㄦ垨鎵嬫満璁剧疆鐨勯棶棰樸€?
淇锛氫互绠＄悊鍛樿韩浠借繍琛?`D:\DSH\work\fix-adb-guid.ps1`銆傝剼鏈細鑷姩瀹氫綅褰撳墠 USB 绔彛涓婄殑 ADB 鎺ュ彛锛屽厛澶囦唤娉ㄥ唽琛ㄥ埌 `D:\DSH\work\adb-guid-backup.reg`锛屼繚鐣欏巶鍟?GUID锛岃拷鍔?Google GUID锛屽啀閲嶅惎璇?USB 璁惧骞堕噸鍚?adb銆?
娉ㄦ剰锛欸UID 鏄寜 USB 绔彛/瀹炰緥璁板綍鐨勶紱鎹竴涓?USB 鍙ｅ悗濡傛灉鍙堝彉鎴愮┖鍒楄〃锛岄噸鏂拌繍琛屼竴娆¤剼鏈嵆鍙€傝缁嗚褰曡 `D:\DSH\work\ADB-HONOR-GUID-FIX.md`銆?
## 涓枃杈撳叆锛圓DBKeyboard锛?
APK 鏉ユ簮锛歚https://github.com/senzhk/ADBKeyBoard` 鐨?`ADBKeyboard.apk`锛?7,374 瀛楄妭锛孲HA256 `E698ADEA5633135A067B038F9A0CF41BAA4DE09888713A81593FB2B9682CDC59`锛夈€傛湰鏈哄凡淇濆瓨鍒?`D:\DSH\work\ADBKeyboard.apk`銆?
瀹夎涓庡惎鐢細

```powershell
adb install -r D:\DSH\work\ADBKeyboard.apk
adb shell ime enable com.android.adbkeyboard/.AdbIME
```

`phone_text` 妫€娴嬪埌涓枃绛夐潪 ASCII 瀛楃鏃讹紝浼氫复鏃舵妸褰撳墠杈撳叆娉曞垏鍒?ADBKeyboard锛屽彂閫?Base64 鏂囨湰锛屽啀鑷姩鎭㈠鍘熸潵鐨勮緭鍏ユ硶銆備笉闇€瑕佹墜鍔ㄦ妸鎵嬫満閿洏姘镐箙鏀规垚 ADBKeyboard銆?
## 閰嶅 Android 绋嬪簭锛欰DB Pair Bridge

杩欎釜鎻掍欢鍙礋璐?PC 渚х殑 ADB 鍜屻€屾墜鏈哄伐浣滃彴銆嶃€?*棣栨鏃犵嚎閰嶅**杩橀渶瑕佹墜鏈轰笂鐨勯厤濂?App锛屽惁鍒欑敤鎴峰繀椤诲湪銆屾棤绾胯皟璇曘€嶉〉鎵嬫妱閰嶅鐮侊細

- App 鍚嶏細`DSH 鎵嬫満杩炴帴`锛堝寘鍚?`com.dsh.adbpair`锛岀増鏈?2.0锛?- 瀹夎鍖咃細`D:\DSH\work\adb-pair-app\adb-pair-bridge.apk`锛?6,436 bytes锛孲HA256 `0FDA920FD21128887A0C6B53D42AD076BF5CBE67423DAB292DCA3DEA8290E28F`锛?- 婧愮爜锛歚D:\DSH\work\adb-pair-app`
- PC 鐩戝惉鍣細`D:\DSH\work\adb-pair-listener.mjs`锛岄粯璁?`0.0.0.0:17893`锛岀敤 token `dsh-adb-pair-2026` 鏍￠獙
- 鎵嬫満 App 娴佺▼锛氱偣銆岃繛鎺?DSH銆嶁啋 鎵撳紑 Tailscale 骞舵鏌?VPN 鈫?鑷姩寮€鍚棤闅滅 鈫?鎵撳紑鏃犵嚎璋冭瘯鍜岄厤瀵圭爜椤甸潰 鈫?鎶?6 浣嶇爜鍜?`ip:port` POST 缁欑洃鍚櫒 鈫?PC 鎵ц `adb pair`/`adb connect`
- 棣栨瀹夎鍚?PC 闇€瑕佹巿鏉冿細`adb shell pm grant com.dsh.adbpair android.permission.WRITE_SECURE_SETTINGS`锛屽苟鍦ㄦ棤闅滅閲屽惎鐢?`DSH 鎵嬫満杩炴帴`
- 鎵嬫満 App 涓嶅寘鍚?ADB 鏈綋锛屼篃涓嶈姹?root锛涘畠鍙鍙栫郴缁熼厤瀵瑰脊绐楃殑鏂囨湰骞朵笂鎶?- 涓婃灦鎻掍欢甯傚満鏃讹紝鎻掍欢浠撳簱闇€瑕佸悓鏃舵彁渚涜繖涓?APK锛圙itHub Release 鎴栦粨搴?`companion/`锛夛紝骞跺湪 README 閲屽啓鏄庛€屾彃浠跺繀椤绘惌閰?ADB Pair Bridge 浣跨敤銆?
## 闄愬埗涓庢敞鎰?
- 涓枃绛夐潪 ASCII 杈撳叆闇€瑕佹墜鏈哄畨瑁呭苟鍚敤 ADBKeyboard锛坄com.android.adbkeyboard/.AdbIME`锛夛紱鍚﹀垯 `phone_text` 浼氭槑纭姤閿欍€傚凡鍚敤鏃讹紝`phone_text` 浼氫复鏃跺垏鍒?ADBKeyboard锛屾彁浜ゅ悗鑷姩鎭㈠鍘熸潵鐨勮緭鍏ユ硶锛屼笉浼氭妸鎵嬫満閿洏姘镐箙鎹㈡帀銆?- ADB 鏉冮檺寰堥珮锛屽彧鍦ㄥ彲淇＄數鑴戜笂寮€鍚?USB 璋冭瘯锛涗笉鐢ㄦ椂鍏抽棴鏃犵嚎璋冭瘯銆?- 宸ヤ綔鍙版帴鍙ｄ竴寰嬩互 `auth: 'required'` 娉ㄥ唽锛圖SH 0.2.3 璧疯矾鐢遍粯璁ゅ氨瑕佹眰鎺堟潈锛夛紝handler 鍐呭啀鐢?`isTrustedRequest` 鎷掔粷闈?loopback 鐨?Host銆乣sec-fetch-site: cross-site`锛屼互鍙婁笌 Host 涓嶄竴鑷寸殑 `Origin`銆傚疄娴嬶細鏃犲嚟鎹?`GET /android-adb/state` 杩斿洖 401锛屽甫璺ㄧ珯 `Origin` 杩斿洖 403銆俆ailscale 浠ｇ悊鍙敼鍐?Host/Origin锛屼笉棰濆鏆撮湶绔彛銆?- 鐪熸満涓婄殑鐐瑰嚮銆佹粦鍔ㄣ€佽緭鍏ャ€佹埅鍥惧凡鍋氱鍒扮楠岃瘉锛涢娆¤繛鎺ュ悗浠嶅缓璁厛璺?`phone_devices` 鈫?`phone_ui` 鈫?`phone_screenshot`銆?- 瀹炴椂鐢婚潰璧?`/android-adb/frame`锛屼笉鍐欐埅鍥炬枃浠躲€佷笉鍐欐墽琛岃褰曪紱鎵嬪姩銆屾埅灞忋€嶆墠浼氫繚瀛?PNG 骞惰鏃ュ織銆?- 鏃犵嚎 ADB 鑻ラ€氳繃鍏綉 IP 鏆撮湶 5555 绔彛锛屽畨鍏ㄦ€т綆浜?USB / 灞€鍩熺綉 / Tailscale锛涗笉鐢ㄦ椂鍏抽棴鎵嬫満鏃犵嚎璋冭瘯鎴栨墽琛?`adb usb` 鍒囧洖 USB銆?
## 閰嶇疆

`cordis.patch.yml` 涓殑 `adbPath` 鍙敼鎴愬叾浠?platform-tools 璺緞锛沗screenshotDir` 鍙€夛紝榛樿 `%TEMP%\dsh-android-adb\shots`銆?
