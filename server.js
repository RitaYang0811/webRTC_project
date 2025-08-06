const WebSocket = require("ws");

const ws = new WebSocket.Server({ port: 5500 }, () => {
  console.log("WebSocket server is running on ws://localhost:5500");
});

// users 陣列用於儲存所有已連接的使用者資訊
// 每個使用者包含:
// - conn: WebSocket 連線
// - username: 使用者名稱
// - candidates: ICE candidates 陣列
// - offer: WebRTC offer (由撥打者產生)
let users = [];
ws.on("connection", (socket) => {
  console.log("🟩 NEW CLIENT CONNECTED");

  // 接收訊息
  socket.on("message", (message) => {
    const data = JSON.parse(message); // 轉成JSON物件
    const currentUser = findUser(data.username); // 找尋是否有相同的username

    console.log("📩 Received from client:", data.type, "from", data.username);

    switch (data.type) {
      case "username":
        if (currentUser) {
          console.log("Username already exists:", data.username);
          return;
        }
        const newUser = {
          conn: socket,
          username: data.username,
          candidates: [],
        };
        users.push(newUser);
        console.log(
          "Users:",
          users.map((u) => u.username)
        );
        break;

      case "store_offer":
        if (!currentUser) return;
        // 儲存 offer - 此時的 currentUser 是發起通話的人 (caller)
        currentUser.offer = data.offer;
        currentUser.role = "caller"; // 標記為發起人
        console.log("Stored offer from caller:", currentUser.username);
        break;

      case "store_candidate":
        if (!currentUser) return;
        // store_candidate 只由發起方 (sender/caller) 使用
        currentUser.role = "caller"; // 標記為發起人
        // 儲存 ICE candidate
        if (!currentUser.candidates) currentUser.candidates = [];
        currentUser.candidates.push(data.candidate);
        console.log("Stored candidate from caller:", currentUser.username);
        break;

      case "send_answer":
        if (!currentUser) return;
        // 此時的 currentUser 是接收通話的人，正在發送 answer
        currentUser.role = "callee"; // 標記為接收人

        // 找到發起通話的人
        const caller = users.find((u) => u.role === "caller");
        if (caller) {
          console.log(
            "Sending answer from:",
            currentUser.username,
            "to caller:",
            caller.username
          );
          sendData(
            {
              type: "answer",
              answer: data.answer,
            },
            caller.conn
          );
        }
        break;

      case "send_candidate":
        if (!currentUser) return;
        // send_candidate 只由接收方 (receiver/callee) 使用
        currentUser.role = "callee"; // 標記為接收人

        // 找到發起通話的人 (caller)
        const callerForCandidate = users.find((u) => u.role === "caller");
        if (callerForCandidate) {
          console.log(
            "Sending candidate from callee:",
            currentUser.username,
            "to caller:",
            callerForCandidate.username
          );
          // callee傳給caller的candidate
          sendData(
            {
              type: "candidate",
              candidate: data.candidate,
            },
            callerForCandidate.conn
          );
        }
        break;

      case "join_call":
        if (!currentUser) {
          console.log("User not found for join_call:", data.username);
          return;
        }
        // 此時的 currentUser 是接收通話的人
        currentUser.role = "callee"; // 標記為接收人

        // 找到發起通話的人
        const callerUser = users.find((u) => u.role === "caller");
        if (callerUser && callerUser.offer) {
          console.log(
            "Sending offer from caller:",
            callerUser.username,
            "to callee:",
            currentUser.username
          );
          sendData(
            {
              type: "offer",
              offer: callerUser.offer,
            },
            socket
          );

          if (callerUser.candidates?.length > 0) {
            callerUser.candidates.forEach((candidate) => {
              console.log("Sending candidate from caller to callee");
              // caller傳給callee的candidate
              sendData(
                {
                  type: "candidate",
                  candidate: candidate,
                },
                socket
              );
            });
          } else {
            console.log("No candidates to send from caller");
          }
        }
        break;
    }
  });

  // 處理斷線
  socket.on("close", () => {
    console.log("Client disconnected");
    users = users.filter((u) => u.conn !== socket);
  });
});

// 根據使用者名稱在 users 陣列中尋找使用者
function findUser(username) {
  return users.find((user) => user.username === username);
}

// 傳送 JSON 格式資料給指定的連線
function sendData(data, conn) {
  return conn.send(JSON.stringify(data));
}
