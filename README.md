## WebRTC 簡介

**WebRTC =Web Real-Time Communication**，由 Google 推出的 open source ，讓瀏覽器及 APP 之間可以直接進行影音和資料的傳輸。
雙方能點對點(peer to peer)傳輸影音或資料，減少延遲、降低伺服器負擔。

功能：**視訊通話、語音通話、即時傳檔、遠端螢幕共享**

## 主要解決問題：

傳統傳輸：A 上傳 → 伺服器 → B 下載

**WRTC 傳輸：A ↔ B 直接連線，伺服器只負責連線 (訊號交換/Signaling)**

## WebRTC 提供主要 API：

**多媒體擷取：**

[`getUserMedia`](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) ：取得使用者的攝影機、麥克風串流
[`MediaRecorder`](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder) ：錄製多媒體數據

**P2P 連線：**

[`RTCPeerConnection`](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection)：WebRTC 建立溝通最核心的功能

- 建立兩個裝置的 P2P 連線，並負責影音傳輸
- 包含 ICE Candidate、連線狀態監控

**檔案傳輸**
[`RTCDataChannel`](https://developer.mozilla.org/en-US/docs/Web/API/RTCDataChannel) ：該 API 能夠在雙方使用者之間建立一個雙向的數據通道連接。

參考資料：https://ithelp.ithome.com.tw/articles/10238383

## **WebRTC 的工作流程**

雖然 WebRTC 是 P2P，但兩端還是需要先「找到彼此」，這叫做 **Signaling（訊號交換）**，流程如下：

1. **A 取得影音流**（`getUserMedia()`）
2. **A 建立 RTCPeerConnection**
3. **A 產生 SDP Offer**（連線設定資訊）
4. **透過 Signaling Server 把 Offer 傳給 B**（可以用 WebSocket）
5. **B 建立 RTCPeerConnection**
6. **B 回應 SDP Answer**
7. **雙方交換 ICE Candidates**（透過 STUN / TURN 找出可連線的 IP）
8. **完成 P2P 連線**
9. **直接傳影音或資料**

## **STUN 與 TURN 伺服器**

- **STUN Server**：幫雙方找出可用的公網 IP/Port，讓 P2P 能建立
- **TURN Server**：當 P2P 無法建立（如防火牆阻擋）時，會中繼影音資料（TURN 會有流量成本）

# 連線實作

## **1. A 取得影音流**

```
 navigator.mediaDevices
	 .getUserMedia({
		 video: {
        frameRate: 30,
        width: { min: 640, ideal: 720, max: 1920 },
        aspectRatio: 1.3333,
      },
      audio: true,
	 )
	 .then((stream)=>{.....})
	 .catch()
```

## **2. A 建立 RTCPeerConnection ，將 Offer 和 ICE Candidate 資訊傳送給對方**

- **Offer** → 用 `createOffer()` 產生
- **ICE Candidate** → 用監聽 `onicecandidate` 自動獲得

### 信令流程：

1. **A 呼叫 `createOffer()` → 產生 Offer**（包含自己支援的影音編碼、網路連線設定…）
2. **A 設定 `setLocalDescription(offer)`**
3. **A 監聽 `onicecandidate` → 每找到一個候選位址就傳給對方**
4. **B 收到 Offer 後 → 呼叫 `createAnswer()` 回應**
5. **B 同樣監聽 `onicecandidate`，找到候選位址也傳給 A**

### 流程：

1. **A 要開啟通話，先建立 RTCPeerConnection**

```jsx
// 設定 STUN 伺服器（協助 NAT 穿透）
let configuration = {
  iceServers: [
    {
      urls: [
        "stun:stun.l.google.com:19302",
        "stun:stun1.l.google.com:19302",
        "stun:stun2.l.google.com:19302",
      ],
    },
  ],
};

// 建立 RTCPeerConnection
peerConnection = new RTCPeerConnection(configuration);
```

1. **建立及傳送 Offer：**

   **2-1. `createOffer()`** 產生一份 SDP（只是一份物件，還沒生效）

   **2-2. `setLocalDescription()`** 把我自己產生的 SDP（Offer 或 Answer）設定成本端的連線描述，並且開始 ICE 探測

   1. **設定本端的媒體參數**
      - 告訴 `RTCPeerConnection`：「我打算用這份 SDP 當作我的設定」
      - SDP 裡有編碼方式、媒體流數量、加密金鑰資訊、網路設定等
   2. **觸發 ICE Candidate 搜尋**
      - 一旦呼叫 `setLocalDescription()`，瀏覽器就會開始嘗試找到所有可用的網路路徑（IP + Port）
      - 然後透過 `onicecandidate` 事件把找到的候選位址一個一個吐出來

   補充：

   - Offer 不是影片/聲音的數據，而是 **「我可以用什麼方式傳」的規格表**
   - 裡面包含 **媒體規格 + 加密金鑰資訊 + 可能的連線方式（部分 ICE 資訊）**

```jsx
// 建立 Offer 並傳送給伺服器
function createAndSendOffer() {
  peerConnection.createOffer(
    (offer) => {
      // 設定本地 SDP 描述
      peerConnection.setLocalDescription(offer);
      // 將 offer 傳送到信令伺服器
      sendData({
        type: "store_offer",
        offer: offer,
      });
    },
    (error) => {
      console.error("Error creating offer:", error);
    }
  );
}
```

1. **監聽 `onicecandidate` 事件：**
   - 當當找到**網路連線資訊**（ICE Candidate）時觸發**`onicecandidate` ，**
     每次找到一個候選位址都會觸發一次，把它傳給對方，對方用 `addIceCandidate()` 來加進連線嘗試中
   - **事件物件 e**
     - `e.candidate` 是瀏覽器找到的 **一種可能的連線方式**（例如：本地 IP、公共 IP、透過 STUN/TURN Server 的位址）。
     - 如果 `e.candidate` 是 `null`，代表瀏覽器已經找完所有候選連線方式。
   - **傳給信令伺服器**
     `sendData({ type: "store_candidate", candidate: e.candidate })`是把找到的 candidate 送到 **信令伺服器**，再轉發給另一端，讓雙方都知道彼此可能的連線方式。

```jsx
// 當產生 ICE candidate 時，先將資訊傳給伺服器，當對方用戶也建立連線後，才會將 ICE candidate 資訊傳送給對方
peerConnection.onicecandidate = (e) => {
  if (e.candidate) {
    sendData({
      type: "store_candidate",
      candidate: e.candidate,
    });
  }
};
```

- **`getTracks()` `addTrack()` 方法：**
  - `stream` 是剛剛在 `getUserMedia()` 拿到的 **本地串流**（包含音訊和視訊）。
  - `getTracks()` 會回傳這個串流中的所有 **MediaStreamTrack**（通常有一個 `kind: "audio"` 和一個 `kind: "video"`）。
  - `addTrack(track, stream)` 會把單一的軌道（track）加到 `RTCPeerConnection` 裡，讓它能透過 WebRTC 傳到對方。

```jsx
// 將本地串流內容傳送給對方
stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));
```

- **監聽 `ontrack` 事件：**
  - 當對方透過 `addTrack()` 傳來音訊／視訊時，`ontrack` 事件就會被觸發。
  - `e.streams` 是一個陣列，包含從對方那邊傳來的 **MediaStream**（可能有音訊、視訊或兩者）。
  - `remoteVideo.srcObject = e.streams[0];` 就是把這個遠端串流直接掛到 HTML `<video>` 元素上，讓你看到對方的影像（或聽到對方的聲音）。
