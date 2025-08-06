// 建立 WebSocket 連線（與信令伺服器溝通用）
const websocket = new WebSocket("ws://localhost:5500");
websocket.onopen = () => {
  console.log("🟢 WebSocket connection established");
  websocket.send(JSON.stringify({ type: "test", msg: "Hello World!" }));
};

// 接收伺服器傳來的訊息
websocket.onmessage = (event) => {
  console.log("📩 Received from server:", event.data);
  handleSingnallingData(JSON.parse(event.data)); // 將收到的 JSON 轉成物件
};

// 處理信令資料（根據 type 判斷要做什麼）
function handleSingnallingData(data) {
  switch (data.type) {
    case "answer":
      // 把對方的 SDP 描述 (Answer)套用到本端。
      peerConnection.setRemoteDescription(data.answer);
      break;
    case "candidate":
      // 把對方傳來的 ICE Candidate，加到我的 PeerConnection 裡
      peerConnection.addIceCandidate(data.candidate);
      break;
  }
}

let username = "";
function sendUserName() {
  username = document.querySelector("#username_input").value;
  console.log("Username:", username);
  // 傳送使用者名稱給伺服器
  sendData({
    type: "username",
  });
}

function sendData(data) {
  data.username = username;
  websocket.send(JSON.stringify(data));
}

// 開始視訊通話
let localStream = null;
let peerConnection = null;
function startCall() {
  document.querySelector("#video_call").style.display = "inline";
  // 取得使用者影音設備
  navigator.mediaDevices
    .getUserMedia({
      video: {
        frameRate: 30,
        width: { min: 640, ideal: 720, max: 1920 },
        aspectRatio: 1.3333,
      },
      audio: true,
    })
    .then((stream) => {
      // 儲存並顯示本地串流
      localStream = stream;
      document.querySelector("#local_video").srcObject = stream;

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
      // 加入本地串流內容傳送給對方
      stream
        .getTracks()
        .forEach((track) => peerConnection.addTrack(track, stream));
      // 當接收到遠端串流時顯示
      peerConnection.ontrack = (e) => {
        let remoteVideo = document.querySelector("#remote_video");
        remoteVideo.srcObject = e.streams[0];
      };
      // 當有網路連線資訊 (ICE candidate) 時，傳送給伺服器
      peerConnection.onicecandidate = (e) => {
        if (e.candidate) {
          sendData({
            type: "store_candidate",
            candidate: e.candidate,
          });
        }
      };
      createAndSendOffer();
    })
    .catch((error) => {
      console.error("Error accessing media devices.", error);
      alert(
        "Unable to access camera and microphone. Please check permissions."
      );
    });
}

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

//設定靜音
let isAudio = true;
function muteAudio() {
  isAudio = !isAudio;
  localStream.getAudioTracks()[0].enabled = isAudio;
}
let isVideo = true;
function muteVideo() {
  isVideo = !isVideo;
  localStream.getVideoTracks()[0].enabled = isVideo;
}
