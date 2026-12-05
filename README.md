# dsh-plugin-android-adb

通过 Android ADB 在 DSH 内操作手机，并在 DSH 右侧栏提供「手机工作台」。

## 当前状态

+ 插件版本：0.1.5
- 已安装到 DSH Web profile（`D:\DSH\home\profiles\web`）
- Host 工具：14 个 `phone_*` 工具
- 工作台：会话输入框下方「手机工作台」按钮 → 右侧栏
- ADB：`D:\DSH\work\platform-tools\adb.exe`（1.0.41 / 37.0.3）
- 已连接真机：荣耀 400（`DNN_AN00`），USB 与无线 ADB 均可用
- 已端到端验证：`phone_devices`、`phone_screenshot`、`phone_key home`、`phone_ui`、`phone_tap`、`phone_swipe`、`phone_text`、工作台实时画面与无线连接
- 自动重连：工作台「自动连接 / 开启自动重连」，或工具 `phone_auto_connect`

## 连接手机

### USB

1. 手机打开开发者选项和「USB 调试」。
2. 数据线连接电脑。
3. 手机上点「允许 USB 调试」。
4. 在 DSH 里调用 `phone_devices`，或在工作台点「刷新」。

### 无线 ADB（Android 11+）

手机：开发者选项 → 无线调试 →「使用配对码配对设备」。

1. `phone_pair`：填手机显示的 IP、**配对端口**、6 位配对码。
2. `phone_connect`：填手机「无线调试」主页面显示的 IP 和**连接端口**。
   - 配对端口和连接端口不是同一个，连接端口不要照抄配对端口。
3. 成功后 `phone_devices` 会列出 `192.168.x.x:端口`。

如果手机是 USB 已连接状态，也可以直接 `phone_usb_wireless`：插件会在手机上执行 `adb tcpip 5555`，再连接 Wi-Fi 地址，之后可以拔掉数据线。

### 自动无线连接

手机端只需手动完成三件事：打开 Tailscale、打开开发者选项、打开「无线调试」。首次使用还需在「无线调试 → 使用配对码配对设备」里配对一次（之后不再需要配对码）。

之后插件会：

1. 从 Tailscale 状态里找到在线的 Android peer，或使用上次成功的主机；
2. 依次尝试 5555、上次端口、`adb mdns services` 发现的端口；
3. 连接成功后如果端口不是 5555，自动执行 `adb tcpip 5555` 并改用 5555；
4. 工作台打开时每 15 秒自动重试；也可点「自动连接」立即扫描。

如果「无线调试」关闭，插件无法远程把它打开（没有 ADB 通道）；这是 Android 的安全限制。首次配对也必须由手机显示配对码。

## 工作台

工作台默认使用 H.264 实时流：插件通过 `adb exec-out screenrecord --output-format=h264` 取手机屏幕编码，交给本机 `ffmpeg` 转成 MJPEG，再以 `multipart/x-mixed-replace` 推给 DSH 页面。延迟和帧率由手机编码器、ffmpeg 解码和网络共同决定；比逐帧 `screencap` 流畅得多。

依赖本机 `ffmpeg`：默认查找 `D:\\DSH\\work\\ffmpeg`，也可用环境变量 `FFMPEG_PATH` 指定 `ffmpeg.exe`。找不到时自动退回原来的 PNG 逐帧模式，不会导致工作台不可用。

会话输入框下方点击「手机工作台」，右侧栏会显示：

- 设备下拉框和连接状态
- 实时手机画面（默认每 0.3 秒请求一次；服务端单飞抓帧并缓存 220ms，可「暂停实时」）
- 「刷新 / 截屏 / 读屏 / 返回 / Home」按钮
- 无线地址输入框与「无线连接 / 断开」按钮（地址会记住）
- 「自动连接 / 开启自动重连」按钮和自动连接状态
- 实时执行记录（工具名、耗时、状态、错误；历史无设备错误可折叠）
- 当前 ADB 路径和版本

工作台只负责展示和快捷操作；复杂操作（按文字点击、滑动、输入、打开 App、shell）通过会话里的工具完成。

## 工具

| 工具 | 用途 |
| --- | --- |
| `phone_devices` | 列出 USB / 无线设备 |
| `phone_pair` | Android 11+ 无线配对 |
| `phone_connect` | 连接已配对无线设备 |
| `phone_auto_connect` | 自动发现并连接无线 ADB，必要时扫端口并固定到 5555 |
| `phone_usb_wireless` | USB 转无线 ADB |
| `phone_disconnect` | 断开无线设备 |
| `phone_ui` | 读取当前界面节点（文字、id、描述、坐标） |
| `phone_screenshot` | 截图并作为图片返回会话 |
| `phone_tap` | 按坐标或文字/id/描述点击 |
| `phone_swipe` | 滑动 |
| `phone_text` | 输入文字（ASCII；中文自动切换 ADBKeyboard 并恢复原输入法） |
| `phone_key` | 返回 / Home / Enter / 音量等按键 |
| `phone_open_app` | 按包名启动 App |
| `phone_shell` | 原始 adb shell（高级调试） |

## Windows 识别不到设备（荣耀/华为）

现象：设备管理器里能看到 `ADB Interface`，驱动正常，但 `adb devices` 一直是空列表，手机也不弹授权框。

原因：Windows 没有把该 ADB 接口注册到 adb 查询的 Google 设备接口 GUID `{f72fe0d4-cbcb-407d-8814-9ed673d0dd6b}`，所以 adb 的 USB 枚举直接看不到设备；不是数据线、驱动或手机设置的问题。

修复：以管理员身份运行 `D:\DSH\work\fix-adb-guid.ps1`。脚本会自动定位当前 USB 端口上的 ADB 接口，先备份注册表到 `D:\DSH\work\adb-guid-backup.reg`，保留厂商 GUID，追加 Google GUID，再重启该 USB 设备并重启 adb。

注意：GUID 是按 USB 端口/实例记录的；换一个 USB 口后如果又变成空列表，重新运行一次脚本即可。详细记录见 `D:\DSH\work\ADB-HONOR-GUID-FIX.md`。

## 中文输入（ADBKeyboard）

APK 来源：`https://github.com/senzhk/ADBKeyBoard` 的 `ADBKeyboard.apk`（17,374 字节，SHA256 `E698ADEA5633135A067B038F9A0CF41BAA4DE09888713A81593FB2B9682CDC59`）。本机已保存到 `D:\DSH\work\ADBKeyboard.apk`。

安装与启用：

```powershell
adb install -r D:\DSH\work\ADBKeyboard.apk
adb shell ime enable com.android.adbkeyboard/.AdbIME
```

`phone_text` 检测到中文等非 ASCII 字符时，会临时把当前输入法切到 ADBKeyboard，发送 Base64 文本，再自动恢复原来的输入法。不需要手动把手机键盘永久改成 ADBKeyboard。

## 配套 Android 程序：ADB Pair Bridge

这个插件只负责 PC 侧的 ADB 和「手机工作台」。**首次无线配对**还需要手机上的配套 App，否则用户必须在「无线调试」页手抄配对码：

- App 名：`DSH 手机连接`（包名 `com.dsh.adbpair`，版本 2.0）
- 安装包：`D:\DSH\work\adb-pair-app\adb-pair-bridge.apk`（66,436 bytes，SHA256 `0FDA920FD21128887A0C6B53D42AD076BF5CBE67423DAB292DCA3DEA8290E28F`）
- 源码：`D:\DSH\work\adb-pair-app`
- PC 监听器：`D:\DSH\work\adb-pair-listener.mjs`，默认 `0.0.0.0:17893`，用 token `dsh-adb-pair-2026` 校验
- 手机 App 流程：点「连接 DSH」→ 打开 Tailscale 并检查 VPN → 自动开启无障碍 → 打开无线调试和配对码页面 → 把 6 位码和 `ip:port` POST 给监听器 → PC 执行 `adb pair`/`adb connect`
- 首次安装后 PC 需要授权：`adb shell pm grant com.dsh.adbpair android.permission.WRITE_SECURE_SETTINGS`，并在无障碍里启用 `DSH 手机连接`
- 手机 App 不包含 ADB 本体，也不要求 root；它只读取系统配对弹窗的文本并上报
- 上架插件市场时，插件仓库需要同时提供这个 APK（GitHub Release 或仓库 `companion/`），并在 README 里写明「插件必须搭配 ADB Pair Bridge 使用」

## 限制与注意

- 中文等非 ASCII 输入需要手机安装并启用 ADBKeyboard（`com.android.adbkeyboard/.AdbIME`）；否则 `phone_text` 会明确报错。已启用时，`phone_text` 会临时切到 ADBKeyboard，提交后自动恢复原来的输入法，不会把手机键盘永久换掉。
- ADB 权限很高，只在可信电脑上开启 USB 调试；不用时关闭无线调试。
+ 工作台接口一律以 `auth: 'required'` 注册（DSH 0.2.3 起路由默认就要求授权），并且每个 handler 都调用 `ctx.connection.admit({ headers })` 把请求交给 DSH 宿主判定准入（0.2.2 起 `connection.admit` 取代了 `requestRejection`）；之后再叠加插件自己的 `isTrustedRequest`，拒绝非 loopback 的 Host、`sec-fetch-site: cross-site`，以及与 Host 不一致的 `Origin`。实测：无凭据 `GET /android-adb/state` 返回 401，带跨站 `Origin` 返回 403。Tailscale 代理只改写 Host/Origin，不额外暴露端口。
- 真机上的点击、滑动、输入、截图已做端到端验证；首次连接后仍建议先跑 `phone_devices` → `phone_ui` → `phone_screenshot`。
- 实时画面走 `/android-adb/frame`，不写截图文件、不写执行记录；手动「截屏」才会保存 PNG 并记日志。
- 无线 ADB 若通过公网 IP 暴露 5555 端口，安全性低于 USB / 局域网 / Tailscale；不用时关闭手机无线调试或执行 `adb usb` 切回 USB。

## 配置

`cordis.patch.yml` 中的 `adbPath` 可改成其他 platform-tools 路径；`screenshotDir` 可选，默认 `%TEMP%\dsh-android-adb\shots`。
