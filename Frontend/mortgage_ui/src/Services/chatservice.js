import * as signalR from "@microsoft/signalr";

let chatConnection = null;
let notificationConnection = null;

// ==========================
// CHAT HUB CONNECTION
// ==========================
export const startChatConnection = async () => {
  if (chatConnection) return chatConnection;

  chatConnection = new signalR.HubConnectionBuilder()
    .withUrl("https://localhost:7171/chatHub", {
      // Always read the token at connection time — not captured at module load
      accessTokenFactory: () => localStorage.getItem("accessToken")
    })
    .withAutomaticReconnect()
    .build();

  try {
    await chatConnection.start();
    console.log("Chat SignalR Connected");
  } catch (err) {
    console.error("Chat SignalR Connection Error:", err);
    chatConnection = null; // reset so next call can retry
  }

  return chatConnection;
};

export const getChatConnection = () => chatConnection;

// ==========================
// NOTIFICATION HUB CONNECTION
// ==========================
export const startNotificationConnection = async () => {
  if (notificationConnection) return notificationConnection;

  notificationConnection = new signalR.HubConnectionBuilder()
    .withUrl("https://localhost:7171/notificationHub", {
      accessTokenFactory: () => localStorage.getItem("accessToken")
    })
    .withAutomaticReconnect()
    .build();

  try {
    await notificationConnection.start();
    console.log("Notification SignalR Connected");
  } catch (err) {
    console.error("Notification SignalR Connection Error:", err);
    notificationConnection = null; // reset so next call can retry
  }

  return notificationConnection;
};

export const getNotificationConnection = () => notificationConnection;

// ==========================
// DISCONNECT ALL (call on logout)
// Stops both connections and resets the singletons so the
// next user who logs in gets a fresh connection with their token.
// ==========================
export const disconnectAll = async () => {
  try {
    if (chatConnection) {
      chatConnection.off("ReceiveMessage");
      await chatConnection.stop();
      console.log("Chat SignalR Disconnected");
    }
  } catch (err) {
    console.error("Error stopping chat connection:", err);
  } finally {
    chatConnection = null;
  }

  try {
    if (notificationConnection) {
      notificationConnection.off("ReceiveNotification");
      await notificationConnection.stop();
      console.log("Notification SignalR Disconnected");
    }
  } catch (err) {
    console.error("Error stopping notification connection:", err);
  } finally {
    notificationConnection = null;
  }
};
