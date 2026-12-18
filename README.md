# 彼处 · Elsewhere

输入一个词，让音乐从那里开始。

彼处是一款在本机运行的 AI 器乐播放器。模型根据文字设计配器、节拍、调式和乐谱，浏览器用 SoundFont 采样和 Web Audio 合成器演奏。播放中可以换词，旧场景会持续到新乐谱准备好，再沿节拍交叉淡化。

![彼处播放器，雾隐山林场景](docs/preview.png)

## 快速试听

需要 [Node.js 22 或更高版本](https://nodejs.org/) 和支持 Web Audio 的现代浏览器。项目没有 npm 运行时依赖。下载仓库并解压后，在项目根目录运行：

```sh
npm start
```

打开 [127.0.0.1:8794](http://127.0.0.1:8794/)，点右上角「试听」即可播放本地示范曲。也可以打开「混音」，选择音色后点「听一听」。这两项无需密钥。

macOS 用户也可以双击 [启动彼处.command](启动彼处.command)。关闭启动服务的终端或按 Ctrl+C 可以停止服务。如果端口已占用，可在 macOS 或 Linux 上运行 `ELSE_PORT=8800 npm start`。

## 让模型作曲

1. 打开「API 设置」，填写可信服务的地址、模型名和自己的 API 密钥。
2. 点「测试生成」检查服务能否返回有效乐谱，再点「应用配置」。
3. 输入「远处的灯塔」等主题并提交。下一段会在当前段落播放完之前请求。试试继续输入「风小了，留一把吉他」。
4. 打开「混音」查看本段的配器和节拍，单独调节各个声部。

| 服务 | API 地址示例 | 模型示例 |
| --- | --- | --- |
| DeepSeek 官方 | `https://api.deepseek.com` | `deepseek-v4-flash` |
| OpenAI | `https://api.openai.com/v1` | `gpt-4.1-mini` |
| 本地兼容服务 | `http://127.0.0.1:11434/v1` | 已安装的模型名 |

请以账户实际可用的模型为准。服务需支持 Chat Completions 和 JSON 乐谱输出。地址可以包含末尾的 `/chat/completions`。远程服务要求 HTTPS，本机 HTTP 可留空密钥。

**联网参考默认关闭。** 应用 DeepSeek 官方配置后，可在设置中勾选「联网参考」。每个新主题会额外请求一次 `deepseek-flash`，由模型判断是否需要搜索。检索成功时，混音面板会显示摘要和来源。搜索失败或超过 35 秒时跳过，续写复用已有摘要。参见 [DeepSeek Web Tools](https://api-docs.deepseek.com/guides/web_tools/)。

### 时长和费用

- 每段目标为 60–90 秒。实际时长取决于模型写出的音符、节拍和休止。接口过慢时，播放器会临时回放已有段落，并标记「过渡回放」。
- DeepSeek 官方接口开启思考与 JSON 模式。首次输出上限为 32,768 tokens，截断重试上限为 65,536 tokens。单次生成超时为 5 分钟。
- 测试生成、自动续写、搜索和重试都可能产生费用。无效回谱最多自动重试一次。暂停会停止发起新的续写，已发出的请求仍可能计费。
- 建议前台播放。浏览器后台节流、设备休眠、长网络延迟都可能影响衔接。

## 密钥与隐私

本地服务只监听 `127.0.0.1`。默认配置仅存在服务进程的内存中，同一服务下的标签页共享配置。在浏览器中输入的场景、上段乐谱及可选的资料摘要会发给你配置的服务。不要在提示词里放入敏感信息。

- **macOS 钥匙串**。安装 Xcode Command Line Tools 后可运行 `npm run build:keychain`，再启动服务。双击启动器也会尝试编译。勾选「保存到 Mac 钥匙串」后应用配置，下次可手动载入。未编译助手时仍可用临时密钥。
- **环境变量**。启动时读取 `OPENAI_API_KEY` 和 `OPENAI_MODEL`，用于默认 OpenAI 地址。程序不会自动读取 .env 文件。
- 不要将密钥、钥匙串导出文件或带凭据的截图提交到仓库。此项目面向本机单用户，不要直接转发到公网。GitHub Pages 无法运行 Node 服务。

## 开发和验证

```sh
npm test
npm run test:browser
```

第一条命令检查语法、音源校验和、模拟 API、异常回谱与联网参考。第二条使用独立的临时 Chrome 配置，检查浏览器播放、换词、缓冲、检索复用及音频渲染。可通过 `CHROME_BIN` 指定 Chrome 或 Chromium 路径。测试不需要真实密钥，不调用付费模型。

| 文件 | 职责 |
| --- | --- |
| [server.mjs](server.mjs) | 本地 HTTP 服务、配置及请求生命周期 |
| [score.mjs](score.mjs) · [response.mjs](response.mjs) | 作曲要求、乐谱校验、模型响应与重试 |
| [research.mjs](research.mjs) | 可选的音乐资料检索与来源提取 |
| [music.js](music.js) · [bank.js](bank.js) | 播放队列、交叉淡化、合成和采样 |
| [index.html](index.html) · [land.js](land.js) · [settings.js](settings.js) | 界面、场景绘制和配置 |
| [tests/](tests/) | 本地集成与浏览器测试 |

[早期设计稿](Melody_Project_Design_v0.2.md) 记录了从独奏旋律开始的构想，部分操作和参数已发生变化。

## 音源与许可

内置 [S. Christian Collins 的 GeneralUser GS](https://github.com/mrbumpy409/GeneralUser-GS) 音源，约 32 MB。播放器使用 128 个标准音色和一套鼓组。音源遵循 [作者许可原文](GeneralUser-LICENSE.txt)，作者在其中说明了部分早期样本来源的不确定性。

项目自身代码尚未指定开源许可证。第三方音源许可仅适用于相应资源。
