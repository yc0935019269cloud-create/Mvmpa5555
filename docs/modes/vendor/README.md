# 第三方函式庫（ACP-8 手機遙控用）

只有 `remote.html?role=screen|remote` 會載入；單機模式不載入。檔案未修改，直接取自 npm 官方發布版。

| 檔案 | 套件與版本 | 來源 tarball | 授權 | SHA-256（檔案） |
|---|---|---|---|---|
| `peerjs-1.5.5.min.js` | peerjs 1.5.5（`dist/peerjs.min.js`） | https://registry.npmjs.org/peerjs/-/peerjs-1.5.5.tgz | MIT，見 `peerjs-LICENSE.txt` | 7604d8c31bec4f134b0d15c2d80b1d095ea18af005354f439f14291fcd7b4168 |
| `qrcode-generator-2.0.4.js` | qrcode-generator 2.0.4（`dist/qrcode.js`） | https://registry.npmjs.org/qrcode-generator/-/qrcode-generator-2.0.4.tgz | MIT（Kazuhiko Arase，授權聲明在檔案開頭；套件未附獨立 LICENSE 檔） | 79ec86f82856005b1c887905cfccfcfbec3821ca61c7fd5a952faa5f778f791c |

PeerJS 連線使用其公用配對伺服器 `0.peerjs.com`（免帳號、免金鑰、無可用保證）；函式庫內建的 TURN 帳密是 PeerJS 公開給所有人共用的，不是本專案的秘密。
