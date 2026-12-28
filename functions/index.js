const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const RETRYABLE_TICKET_ERRORS = new Set([
  "MessageRateExceeded",
  "DeviceRateExceeded",
  "ExpoServerError",
  "InternalServerError",
  "TooManyRequests",
]);
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

exports.ensureWallet = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to claim Drops.");
  const uid = request.auth.uid;
  const walletRef = db.doc(`users/${uid}/wallet/main`);
  const grantRef = db.doc(`users/${uid}/dropLedger/starter_grant`);
  return db.runTransaction(async transaction => {
    const walletSnapshot = await transaction.get(walletRef);
    if (walletSnapshot.exists) {
      const balance = walletSnapshot.get("balance");
      if (!Number.isSafeInteger(balance) || balance < 0) {
        throw new HttpsError("data-loss", "Wallet balance is invalid.");
      }
      return { balance };
    }

    const grantSnapshot = await transaction.get(grantRef);
    if (grantSnapshot.exists) {
      throw new HttpsError("data-loss", "Starter grant exists without a wallet.");
    }
    transaction.create(walletRef, { balance: 20, createdAt: new Date(), updatedAt: new Date() });
    transaction.create(grantRef, {
      type: "starter_grant", amount: 20, direction: "in", createdAt: new Date(),
    });
    return { balance: 20 };
  });
});

exports.transferDrops = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in to send Drops.");
  const senderUid = request.auth.uid;
  const { chatId, amount, transferId } = request.data || {};
  if (typeof chatId !== "string" || chatId.length < 1 || chatId.length > 128 || chatId.includes("/")) {
    throw new HttpsError("invalid-argument", "A valid chat ID is required.");
  }
  if (!Number.isInteger(amount) || amount < 1 || amount > 5) {
    throw new HttpsError("invalid-argument", "Amount must be an integer from 1 to 5 Drops.");
  }
  if (typeof transferId !== "string" || !/^[A-Za-z0-9_-]{20,128}$/.test(transferId)) {
    throw new HttpsError("invalid-argument", "A valid idempotency ID is required.");
  }

  const chatRef = db.doc(`chats/${chatId}`);
  const transferRef = db.doc(`dropTransfers/${transferId}`);
  const senderWalletRef = db.doc(`users/${senderUid}/wallet/main`);
  return db.runTransaction(async transaction => {
    const priorTransfer = await transaction.get(transferRef);
    if (priorTransfer.exists) {
      const prior = priorTransfer.data();
      if (prior.senderUid !== senderUid || prior.chatId !== chatId || prior.amount !== amount) {
        throw new HttpsError("already-exists", "This request ID was already used for a different transfer.");
      }
      return { transferId, balance: prior.senderBalanceAfter, recipientUid: prior.recipientUid };
    }

    const chatSnapshot = await transaction.get(chatRef);
    if (!chatSnapshot.exists) throw new HttpsError("not-found", "Chat was not found.");
    const members = chatSnapshot.get("members");
    if (!Array.isArray(members) || members.length !== 2 || new Set(members).size !== 2 || !members.includes(senderUid)) {
      throw new HttpsError("permission-denied", "Only members of a one-to-one chat can transfer Drops.");
    }
    const recipientUid = members.find(uid => uid !== senderUid);
    if (typeof recipientUid !== "string" || !recipientUid) {
      throw new HttpsError("failed-precondition", "Chat recipient is invalid.");
    }

    const recipientWalletRef = db.doc(`users/${recipientUid}/wallet/main`);
    const senderLedgerRef = db.doc(`users/${senderUid}/dropLedger/${transferId}`);
    const recipientLedgerRef = db.doc(`users/${recipientUid}/dropLedger/${transferId}`);
    const messageRef = chatRef.collection("messages").doc(`drop_${transferId}`);
    const [senderWallet, recipientWallet, senderLedger, recipientLedger, message] = await Promise.all([
      transaction.get(senderWalletRef), transaction.get(recipientWalletRef),
      transaction.get(senderLedgerRef), transaction.get(recipientLedgerRef), transaction.get(messageRef),
    ]);
    if (!senderWallet.exists || !recipientWallet.exists) {
      throw new HttpsError("failed-precondition", "Both chat members must activate their Drops wallet first.");
    }
    if (senderLedger.exists || recipientLedger.exists || message.exists) {
      throw new HttpsError("already-exists", "This transfer ID has already been used.");
    }
    const senderBalance = senderWallet.get("balance");
    const recipientBalance = recipientWallet.get("balance");
    if (!Number.isSafeInteger(senderBalance) || senderBalance < amount
      || !Number.isSafeInteger(recipientBalance) || recipientBalance < 0
      || recipientBalance + amount > Number.MAX_SAFE_INTEGER) {
      if (Number.isSafeInteger(senderBalance) && senderBalance < amount) {
        throw new HttpsError("failed-precondition", "Not enough Drops for this transfer.");
      }
      throw new HttpsError("data-loss", "Wallet balance is invalid.");
    }

    const now = new Date();
    const senderBalanceAfter = senderBalance - amount;
    const recipientBalanceAfter = recipientBalance + amount;
    transaction.update(chatRef, { lastMessage: "Переказ Drops", updatedAt: now });
    transaction.update(senderWalletRef, { balance: senderBalanceAfter, updatedAt: now });
    transaction.update(recipientWalletRef, { balance: recipientBalanceAfter, updatedAt: now });
    transaction.create(transferRef, {
      transferId, chatId, senderUid, recipientUid, amount,
      senderBalanceAfter, recipientBalanceAfter, createdAt: now,
    });
    transaction.create(senderLedgerRef, {
      type: "transfer", direction: "out", amount, counterpartyUid: recipientUid, chatId, createdAt: now,
    });
    transaction.create(recipientLedgerRef, {
      type: "transfer", direction: "in", amount, counterpartyUid: senderUid, chatId, createdAt: now,
    });
    transaction.create(messageRef, {
      type: "drop_transfer", transferId, senderId: senderUid, recipientUid, amount, createdAt: now,
    });
    return { transferId, balance: senderBalanceAfter, recipientUid };
  });
});

async function sendBatchWithRetry(batch, payload) {
  let pending = batch.map((tokenDoc, index) => ({ tokenDoc, payload: payload[index] }));
  for (let attempt = 0; pending.length && attempt < 3; attempt += 1) {
    let response;
    try {
      response = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(pending.map(item => item.payload)),
      });
    } catch {
      if (attempt === 2) {
        console.warn("Expo push request failed", { code: "NETWORK_ERROR" });
        return;
      }
      await wait(500 * (2 ** attempt));
      continue;
    }

    if (!response.ok) {
      const retryable = response.status === 429 || response.status >= 500;
      if (retryable && attempt < 2) {
        await wait(500 * (2 ** attempt));
        continue;
      }
      console.warn("Expo push request failed", { code: `HTTP_${response.status}` });
      return;
    }

    let result;
    try { result = await response.json(); }
    catch {
      console.warn("Expo push response was invalid", { code: "INVALID_RESPONSE" });
      return;
    }
    const tickets = Array.isArray(result.data) ? result.data : [result.data];
    const retry = [];
    await Promise.all(pending.map(async (item, index) => {
      const ticket = tickets[index];
      if (!ticket || ticket.status !== "error") return;
      const code = typeof ticket.details?.error === "string"
        ? ticket.details.error.replace(/[^A-Za-z0-9_]/g, "").slice(0, 64)
        : "UNKNOWN_TICKET_ERROR";
      if (code === "DeviceNotRegistered") {
        await item.tokenDoc.ref.delete();
      } else if (RETRYABLE_TICKET_ERRORS.has(code) && attempt < 2) {
        retry.push(item);
      } else {
        console.warn("Expo push ticket failed", { code });
      }
    }));
    pending = retry;
    if (pending.length && attempt < 2) await wait(500 * (2 ** attempt));
  }
}

exports.notifyChatMessage = onDocumentCreated(
  "chats/{chatId}/messages/{messageId}",
  async event => {
    const message = event.data && event.data.data();
    const chatId = event.params.chatId;
    if (!message || typeof message.senderId !== "string") return;

    const chatSnapshot = await db.doc(`chats/${chatId}`).get();
    if (!chatSnapshot.exists) return;
    const members = chatSnapshot.get("members");
    if (!Array.isArray(members) || !members.includes(message.senderId)) return;

    const recipients = members.filter(uid => typeof uid === "string" && uid !== message.senderId);
    for (const recipientUid of recipients) {
      const tokenSnapshot = await db.collection(`users/${recipientUid}/pushTokens`)
        .where("enabled", "==", true).get();
      const docs = tokenSnapshot.docs.filter(tokenDoc => {
        const token = tokenDoc.get("token");
        return typeof token === "string" && tokenDoc.id === token
          && /^(Expo|Exponent)PushToken\[[^\]]+\]$/.test(token);
      });

      for (let offset = 0; offset < docs.length; offset += 100) {
        const batch = docs.slice(offset, offset + 100);
        const payload = batch.map(tokenDoc => ({
          to: tokenDoc.get("token"),
          title: "Нове повідомлення",
          body: "Ти отримав(-ла) нове повідомлення в Blinging.",
          data: { chatId },
          sound: "default",
          channelId: "default",
        }));
        await sendBatchWithRetry(batch, payload);
      }
    }
  },
);
