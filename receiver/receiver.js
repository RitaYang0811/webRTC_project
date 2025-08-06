// 建立 WebSocket 連線（與信令伺服器溝通用）
const websocket = new WebSocket("ws://localhost:5500");

// 接收伺服器傳來的訊息
websocket.onmessage = (event) => {
  handleSingnallingData(JSON.parse(event.data)); // 將收到的 JSON 轉成物件
};

// 處理信令資料（根據 type 判斷要做什麼）
function handleSingnallingData(data) {
  switch (data.type) {
    case "offer":
      // 把對方的 SDP 描述（Offer）套用到本端。
      peerConnection.setRemoteDescription(data.offer);
      createAndSendAnswer(); // 回應對方的 offer
      break;
    case "candidate":
      // 把對方傳來的 ICE Candidate，加到我的 PeerConnection 裡
      peerConnection.addIceCandidate(data.candidate);
      break;
  }
}

// 建立 answer 並傳送給伺服器
function createAndSendAnswer() {
  peerConnection.createAnswer(
    (answer) => {
      // 設定本地 SDP 描述
      peerConnection.setLocalDescription(answer);
      // 將 answer 傳送到信令伺服器
      sendData({
        type: "send_answer",
        answer: answer,
      });
    },
    (error) => {
      console.error("Error creating answer:", error);
    }
  );
}

function sendData(data) {
  data.username = username;
  websocket.send(JSON.stringify(data));
}

// 開始視訊通話
let localStream = null;
let peerConnection = null;
let username = "";

function joinCall() {
  username = document.querySelector("#username_input").value;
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
      // 加入本地串流
      stream
        .getTracks()
        .forEach((track) => peerConnection.addTrack(track, stream));

      peerConnection.ontrack = (e) => {
        let remoteVideo = document.querySelector("#remote_video");
        remoteVideo.srcObject = e.streams[0];
      };
      // 當產生 ICE candidate 時，傳送給伺服器
      peerConnection.onicecandidate = (e) => {
        if (e.candidate) {
          sendData({
            type: "send_candidate",
            candidate: e.candidate,
          });
        }
      };

      // 先發送使用者名稱
      sendData({
        type: "username",
      });

      // 然後加入通話
      sendData({
        type: "join_call",
      });
    })
    .catch((error) => {
      console.error("Error accessing media devices.", error);
      alert(
        "Unable to access camera and microphone. Please check permissions."
      );
    });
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
