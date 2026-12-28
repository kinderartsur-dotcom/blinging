import React, { useEffect, useRef, useState } from "react";
import { SafeAreaView, View, Text, TextInput, Pressable, ScrollView, StatusBar, KeyboardAvoidingView, Platform, ActivityIndicator, Image } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import * as Notifications from "expo-notifications";
import * as Updates from "expo-updates";
import * as Device from "expo-device";
import Constants from "expo-constants";
import Svg, { Path } from "react-native-svg";
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, EmailAuthProvider, reauthenticateWithCredential, updatePassword, verifyBeforeUpdateEmail, User } from "firebase/auth";
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { mediaDevices, RTCPeerConnection, RTCIceCandidate, MediaStream } from "react-native-webrtc";
import type RTCIceCandidateEvent from "react-native-webrtc/lib/typescript/RTCIceCandidateEvent";
import { auth, db, firebaseReady, functionsClient, storage } from "./src/firebase";

const C = { bg: "#071A17", panel: "#102923", panel2: "#15362E", white: "#F4F7F5", muted: "#9CB3AA", line: "#25483E", green: "#0A5B48", accent: "#8A7CF0" };
type Tab = "Чати" | "Дзвінки" | "Стрічка" | "Пошук" | "Профіль";
type ChatItem = { id: string; members: string[]; memberNames: Record<string,string>; lastMessage?: string; updatedAt?: any };
type MessageItem = { id: string; senderId: string; text?: string; type?: string; amount?: number; createdAt?: any };
type PendingDropTransfer = { transferId: string; chatId: string; amount: number };
type VoiceCallSession = { id: string; chatId: string; callerId: string; calleeId: string; role: "caller" | "callee"; state: "ringing" | "active" | "declined" | "ended"; offer?: any; answer?: any };
type VoicePeerEventTarget = {
  addEventListener(type: "icecandidate", listener: (event: RTCIceCandidateEvent<"icecandidate">) => void): void;
  addEventListener(type: "connectionstatechange", listener: () => void): void;
  removeEventListener(type: "icecandidate", listener: (event: RTCIceCandidateEvent<"icecandidate">) => void): void;
  removeEventListener(type: "connectionstatechange", listener: () => void): void;
};
const pendingDropKey = (uid: string) => `blinging:drops:pending:${encodeURIComponent(uid)}`;

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });

function Boat({ size = 42 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 64 64">
    <Path d="M31 8 8 39l23-8V8Z" fill="#F4F7F5" />
    <Path d="M35 8v23l21 8L35 8Z" fill="#D9E8E1" />
    <Path d="m8 43 24-8 24 8-24 13L8 43Z" fill="#F4F7F5" />
  </Svg>;
}
function Action({ title, onPress, secondary = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable disabled={disabled} onPress={onPress} style={{ backgroundColor: secondary ? C.panel2 : C.green, opacity: disabled ? 0.5 : 1, padding: 15, borderRadius: 14, alignItems: "center", marginTop: 12, borderWidth: secondary ? 1 : 0, borderColor: C.line }}>
    <Text style={{ color: C.white, fontWeight: "800", fontSize: 15 }}>{title}</Text>
  </Pressable>;
}
function Field({ value, onChangeText, placeholder, secure = false, keyboardType = "default", autoCapitalize = "none" }: { value: string; onChangeText: (v:string)=>void; placeholder: string; secure?: boolean; keyboardType?: any; autoCapitalize?: any }) {
  return <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.muted} secureTextEntry={secure} keyboardType={keyboardType} autoCapitalize={autoCapitalize} autoCorrect={false} style={{ backgroundColor: C.bg, borderColor: C.line, borderWidth: 1, borderRadius: 13, padding: 14, color: C.white, marginTop: 10, fontSize: 15 }} />;
}
function Header({ title, back }: { title: string; back?: () => void }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 22 }}>
    {back ? <Pressable onPress={back} style={{ padding: 8 }}><Text style={{ color: C.white, fontSize: 26 }}>‹</Text></Pressable> : <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: C.green, alignItems: "center", justifyContent: "center" }}><Boat size={34} /></View>}
    <View><Text style={{ color: C.white, fontWeight: "900", fontSize: 23 }}>{title}</Text><Text style={{ color: C.muted, fontSize: 12 }}>Blinging · тестова версія</Text></View>
  </View>;
}
export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"Вхід" | "Реєстрація">("Реєстрація");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [tab, setTab] = useState<Tab>("Чати");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [activeChat, setActiveChat] = useState<ChatItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftVersionsRef = useRef<Record<string, number>>({});
  const draftKey = user && activeChat ? JSON.stringify([user.uid, activeChat.id]) : "";
  const draft = drafts[draftKey] ?? "";
  const setDraft = (value: string) => {
    if (draftKey) {
      draftVersionsRef.current[draftKey] = (draftVersionsRef.current[draftKey] ?? 0) + 1;
      setDrafts(previous => ({ ...previous, [draftKey]: value }));
    }
  };
  const authUidRef = useRef<string | null>(null);
  const authSessionRef = useRef(0);
  const sendingRef = useRef<Set<string>>(new Set());
  const pendingSendRef = useRef<Record<string, { id: string; text: string; version: number }>>({});
  const [searchName, setSearchName] = useState("");
  const [foundName, setFoundName] = useState("");
  const [foundUid, setFoundUid] = useState("");
  const [missingProfileUid, setMissingProfileUid] = useState<string | null>(null);
  const [recoveryName, setRecoveryName] = useState("");
  const [recoveryUsername, setRecoveryUsername] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const recoveryRef = useRef<Set<number>>(new Set());
  const [profileName, setProfileName] = useState("");
  const [profileUsername, setProfileUsername] = useState("");
  const [avatarPath, setAvatarPath] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileStatus, setProfileStatus] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [updateStatus, setUpdateStatus] = useState("");
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [dropAmount, setDropAmount] = useState("");
  const [pendingDropTransfer, setPendingDropTransfer] = useState<PendingDropTransfer | null>(null);
  const [dropTransferBusy, setDropTransferBusy] = useState(false);
  const [dropTransferRestoreReady, setDropTransferRestoreReady] = useState(false);
  const [dropRestoreAttempt, setDropRestoreAttempt] = useState(0);
  const pendingDropTransferRef = useRef<PendingDropTransfer | null>(null);
  const dropTransferGuardRef = useRef(false);
  const [voiceCall, setVoiceCall] = useState<VoiceCallSession | null>(null);
  const [voiceCallNotice, setVoiceCallNotice] = useState("");
  const [callMuted, setCallMuted] = useState(false);
  const [callPeerReady, setCallPeerReady] = useState(false);
  const [voiceCallBusy, setVoiceCallBusy] = useState(false);
  const voiceCallSetupRef = useRef(false);
  const voiceCallRef = useRef<VoiceCallSession | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const peerEventCleanupRef = useRef<(() => void) | null>(null);
  const localAudioStreamRef = useRef<MediaStream | null>(null);
  const remoteCandidateQueueRef = useRef<any[]>([]);
  const callListenersRef = useRef<Array<() => void>>([]);
  const pushTokenRef = useRef("");
  const pushRegistrationRef = useRef<Promise<void> | null>(null);
  const tabs: Tab[] = ["Чати", "Дзвінки", "Стрічка", "Пошук", "Профіль"];

  const setVoiceCallSession = (session: VoiceCallSession | null) => {
    voiceCallRef.current = session;
    setVoiceCall(session);
  };

  useEffect(() => {
    if (!auth) { setLoading(false); return; }
    return onAuthStateChanged(auth, u => {
      const nextUid = u?.uid ?? null;
      if (authUidRef.current !== nextUid) {
        if (authUidRef.current !== null) setBusy(false);
        setError("");
        authUidRef.current = nextUid;
        authSessionRef.current += 1;
        pendingSendRef.current = {};
        draftVersionsRef.current = {};
        setDrafts({});
        setActiveChat(null);
        setMessages([]);
        setChats([]);
        setSearchName("");
        setFoundName("");
        setFoundUid("");
        setPassword("");
        setCurrentPassword("");
        setNewPassword("");
        setNewEmail("");
        setProfileName("");
        setProfileUsername("");
        setAvatarPath("");
        setAvatarUrl("");
        setProfileStatus("");
        setMissingProfileUid(null);
        setRecoveryName(""); setRecoveryUsername(""); setRecoveryBusy(false);
      }
      setUser(u);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!user || !db) { setChats([]); return; }
    const q = query(collection(db, "chats"), where("members", "array-contains", user.uid));
    return onSnapshot(q, snap => setChats(snap.docs.map(d => ({ id: d.id, ...d.data() } as ChatItem))), e => setError("Не вдалося завантажити чати: " + e.message));
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !db || !functionsClient) { setWalletBalance(null); return; }
    const firestore = db;
    let active = true;
    const walletRef = doc(firestore, "users", user.uid, "wallet", "main");
    const unsubscribe = onSnapshot(walletRef, snapshot => {
      const balance = snapshot.data()?.balance;
      setWalletBalance(snapshot.exists() && Number.isSafeInteger(balance) && balance >= 0 ? balance : null);
    }, () => { if (active) setError("Не вдалося завантажити баланс Drops."); });
    void (async () => {
      try { await httpsCallable(functionsClient, "ensureWallet")({}); }
      catch { if (active) setError("Не вдалося активувати гаманець Drops. Спробуй ще раз пізніше."); }
    })();
    return () => { active = false; unsubscribe(); setWalletBalance(null); };
  }, [user?.uid]);

  useEffect(() => {
    if (!user) {
      pendingDropTransferRef.current = null;
      setPendingDropTransfer(null); setDropAmount(""); setDropTransferRestoreReady(true);
      return;
    }
    let active = true;
    setDropTransferRestoreReady(false);
    pendingDropTransferRef.current = null;
    setPendingDropTransfer(null);
    void (async () => {
      try {
        const serialized = await AsyncStorage.getItem(pendingDropKey(user.uid));
        let restored: PendingDropTransfer | null = null;
        if (serialized !== null) {
          const parsed = JSON.parse(serialized);
          const valid = parsed && typeof parsed === "object"
            && Object.keys(parsed).sort().join(",") === "amount,chatId,transferId"
            && typeof parsed.chatId === "string" && parsed.chatId.length > 0 && parsed.chatId.length <= 128 && !parsed.chatId.includes("/")
            && Number.isInteger(parsed.amount) && parsed.amount >= 1 && parsed.amount <= 5
            && typeof parsed.transferId === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(parsed.transferId);
          if (valid) restored = parsed as PendingDropTransfer;
          else await AsyncStorage.removeItem(pendingDropKey(user.uid));
        }
        if (!active) return;
        pendingDropTransferRef.current = restored;
        setPendingDropTransfer(restored);
        setDropAmount(restored ? String(restored.amount) : "");
        setDropTransferRestoreReady(true);
      } catch {
        if (active) setError("Не вдалося відновити незавершений переказ. Натисни «Повторити відновлення».");
      }
    })();
    return () => { active = false; };
  }, [user?.uid, dropRestoreAttempt]);

  useEffect(() => {
    if (!user || !db || !activeChat) { setMessages([]); return; }
    const q = query(collection(db, "chats", activeChat.id, "messages"), orderBy("createdAt", "asc"));
    return onSnapshot(q, snap => setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() } as MessageItem))), e => setError("Помилка повідомлень: " + e.message));
  }, [user?.uid, activeChat?.id]);

  useEffect(() => {
    if (!user || !db) return;
    const currentUid = user.uid;
    let active = true;
    let lastProfileKey: string | null = null;
    const unsub = onSnapshot(doc(db, "users", currentUid), { includeMetadataChanges: true }, snap => {
      if (!active || authUidRef.current !== currentUid) return;
      const data = snap.data();
      if (data) {
        const key = JSON.stringify([data.displayName ?? "", data.username ?? "", data.avatarPath ?? ""]);
        if (key !== lastProfileKey) {
          lastProfileKey = key;
          setProfileName(data.displayName ?? ""); setProfileUsername(data.username ?? ""); setAvatarPath(data.avatarPath ?? "");
        }
        setMissingProfileUid(null);
      } else if (!snap.metadata.fromCache) {
        lastProfileKey = null;
        setMissingProfileUid(currentUid);
      }
    }, e => { if (active && authUidRef.current === currentUid) setError("Помилка профілю: " + e.message); });
    return () => { active = false; unsub(); };
  }, [user?.uid]);

  useEffect(() => {
    let active = true;
    setAvatarUrl("");
    if (storage && avatarPath && user && avatarPath === `avatars/${user.uid}/avatar`) {
      getDownloadURL(ref(storage, avatarPath)).then(url => { if (active) setAvatarUrl(url); })
        .catch(() => { if (active) setAvatarUrl(""); });
    }
    return () => { active = false; };
  }, [avatarPath, user?.uid]);

  useEffect(() => {
    if (!user || !db || !Device.isDevice || (Platform.OS !== "ios" && Platform.OS !== "android")) return;
    const firestore = db;
    let active = true;
    const registerPushToken = async () => {
      try {
        if (Platform.OS === "android") {
          await Notifications.setNotificationChannelAsync("default", {
            name: "Повідомлення",
            importance: Notifications.AndroidImportance.DEFAULT,
          });
        }
        let permission = await Notifications.getPermissionsAsync();
        if (permission.status !== "granted") permission = await Notifications.requestPermissionsAsync();
        if (permission.status !== "granted") {
          if (active) setError("Сповіщення вимкнені. Їх можна дозволити в налаштуваннях пристрою.");
          return;
        }
        const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
        if (!projectId) throw new Error("Missing EAS project ID");
        const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
        if (!active) return;
        const platform = Platform.OS;
        const tokenRef = doc(firestore, "users", user.uid, "pushTokens", token);
        await setDoc(tokenRef, { token, platform, enabled: true, updatedAt: serverTimestamp() });
        pushTokenRef.current = token;
      } catch {
        if (active) setError("Не вдалося зареєструвати push-сповіщення на цьому пристрої.");
      }
    };
    const registration = registerPushToken();
    pushRegistrationRef.current = registration;
    void registration.finally(() => {
      if (pushRegistrationRef.current === registration) pushRegistrationRef.current = null;
    });
    return () => { active = false; };
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !db) return;
    const firestore = db;
    let active = true;
    const handled = new Set<string>();
    const session = authSessionRef.current;
    const openChatFromResponse = async (response: Notifications.NotificationResponse) => {
      const identifier = response.notification.request.identifier;
      if (handled.has(identifier)) return;
      handled.add(identifier);
      const chatId = response.notification.request.content.data?.chatId;
      if (typeof chatId !== "string") return;
      try {
        const snapshot = await getDoc(doc(firestore, "chats", chatId));
        if (!active || authSessionRef.current !== session) return;
        if (!snapshot.exists()) return;
        const chat = snapshot.data();
        if (!Array.isArray(chat.members) || !chat.members.includes(user.uid)) return;
        setActiveChat({ id: snapshot.id, ...chat } as ChatItem);
        setTab("Чати");
      } catch { if (active && authSessionRef.current === session) setError("Не вдалося відкрити чат зі сповіщення."); }
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(response => {
      void openChatFromResponse(response);
    });
    void Notifications.getLastNotificationResponseAsync().then(response => {
      if (response) void openChatFromResponse(response);
    }).catch(() => { if (active && authSessionRef.current === session) setError("Не вдалося відновити чат зі сповіщення."); });
    return () => { active = false; subscription.remove(); };
  }, [user?.uid]);

  const registerOrLogin = async () => {
    if (!auth || !db) return;
    const firestore = db;
    setError("");
    if (!email.trim() || password.length < 6) { setError("Вкажи email і пароль щонайменше з 6 символів."); return; }
    const session = authSessionRef.current;
    setBusy(true);
    try {
      if (mode === "Вхід") {
        await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      } else {
        const cleanUsername = username.trim().toLowerCase().replace(/^@/, "");
        if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) throw new Error("Username: 3–20 символів, лише латинські літери, цифри та _.");
        if (displayName.trim().length < 2) throw new Error("Вкажи ім’я довжиною щонайменше 2 символи.");
        const credential = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        await runTransaction(firestore, async tx => {
          const nameRef = doc(firestore, "usernames", cleanUsername);
          const nameSnap = await tx.get(nameRef);
          if (nameSnap.exists()) throw new Error("Цей @username вже зайнятий.");
          tx.set(nameRef, { uid: credential.user.uid });
          tx.set(doc(firestore, "users", credential.user.uid), {
            uid: credential.user.uid,
            displayName: displayName.trim(), username: cleanUsername, createdAt: serverTimestamp()
          });
        });
      }
    } catch (e: any) {
      setError(e?.message?.replace("Firebase: ", "") ?? "Не вдалося виконати дію.");
    } finally {
      if (authSessionRef.current === session) setPassword(previous => previous === password ? "" : previous);
      setBusy(false);
    }
  };

  const completeProfile = async () => {
    if (!db || !user || busy || authUidRef.current !== user.uid) return;
    const session = authSessionRef.current;
    if (recoveryRef.current.has(session)) return;
    const name = recoveryName.trim();
    const handle = recoveryUsername.trim().toLowerCase().replace(/^@/, "");
    if (name.length < 2) { setError("Вкажи ім'я довжиною щонайменше 2 символи."); return; }
    if (!/^[a-z0-9_]{3,20}$/.test(handle)) { setError("Username має містити 3–20 латинських літер, цифр або _."); return; }
    const firestore = db;
    const uid = user.uid;
    recoveryRef.current.add(session); setRecoveryBusy(true); setError("");
    try {
      await runTransaction(firestore, async tx => {
        const profileRef = doc(firestore, "users", uid);
        const nameRef = doc(firestore, "usernames", handle);
        const profileSnap = await tx.get(profileRef);
        if (authSessionRef.current !== session) throw new Error("Сесія змінилась.");
        if (profileSnap.exists()) return;
        const nameSnap = await tx.get(nameRef);
        if (authSessionRef.current !== session) throw new Error("Сесія змінилась.");
        if (nameSnap.exists() && nameSnap.data().uid !== uid) throw new Error("Цей @username вже зайнятий.");
        if (!nameSnap.exists()) tx.set(nameRef, { uid });
        tx.set(profileRef, { uid, displayName: name, username: handle, createdAt: serverTimestamp() });
      });
      if (authSessionRef.current === session) setMissingProfileUid(null);
    } catch (e: any) {
      if (authSessionRef.current === session) setError(e?.message?.replace("Firebase: ", "") ?? "Не вдалося завершити профіль.");
    } finally {
      recoveryRef.current.delete(session);
      if (authSessionRef.current === session) setRecoveryBusy(false);
    }
  };
  const findPerson = async () => {
    if (!db || !user) return;
    const session = authSessionRef.current;
    setError(""); setFoundUid(""); setFoundName("");
    const handle = searchName.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_]{3,20}$/.test(handle)) { setError("Введи точний @username (від 3 до 20 символів)."); return; }
    setBusy(true);
    try {
      const index = await getDoc(doc(db, "usernames", handle));
      if (authSessionRef.current !== session) return;
      if (!index.exists()) throw new Error("Користувача з таким @username не знайдено.");
      const uid = index.data().uid as string;
      if (uid === user.uid) throw new Error("Це твій власний профіль.");
      const profile = await getDoc(doc(db, "users", uid));
      if (authSessionRef.current !== session) return;
      if (!profile.exists()) throw new Error("Профіль поки недоступний.");
      setFoundUid(uid); setFoundName(profile.data().displayName ?? handle);
    } catch (e: any) { if (authSessionRef.current === session) setError(e?.message ?? "Помилка пошуку."); }
    finally { if (authSessionRef.current === session) setBusy(false); }
  };

  const startChat = async (otherUid: string, otherName: string) => {
    if (!db || !user) return;
    const session = authSessionRef.current;
    setError(""); setBusy(true);
    try {
      const ownProfile = await getDoc(doc(db, "users", user.uid));
      if (authSessionRef.current !== session) return;
      const ownName = ownProfile.data()?.displayName;
      if (typeof ownName !== "string" || ownName.trim().length < 2) throw new Error("Спочатку заверши профіль.");
      const members = [user.uid, otherUid].sort();
      const chatId = members.join("_");
      const ref = doc(db, "chats", chatId);
      await runTransaction(db, async tx => {
        const existing = await tx.get(ref);
        if (authSessionRef.current !== session) return;
        if (!existing.exists()) {
          tx.set(ref, {
            members,
            memberNames: { [user.uid]: ownName, [otherUid]: otherName },
            createdAt: serverTimestamp(), lastMessage: "", updatedAt: serverTimestamp()
          });
        }
      });
      if (authSessionRef.current !== session) return;
      const chatData = (await getDoc(ref)).data()!;
      if (authSessionRef.current !== session) return;
      setActiveChat({ id: chatId, ...chatData } as ChatItem);
      setTab("Чати"); setFoundUid(""); setSearchName("");
    } catch (e: any) { if (authSessionRef.current === session) setError("Не вдалося відкрити чат: " + (e?.message ?? "")); }
    finally { if (authSessionRef.current === session) setBusy(false); }
  };

  const sendMessage = async () => {
    if (!db || !user || !activeChat || !draft.trim()) return;
    if (draft.trim().length > 4000) { setError("Повідомлення може містити не більше 4000 символів."); return; }
    const firestore = db, uid = user.uid, chatId = activeChat.id;
    const session = authSessionRef.current;
    const key = draftKey;
    const version = draftVersionsRef.current[key] ?? 0;
    const pendingKey = JSON.stringify([session, key]);
    if (sendingRef.current.has(pendingKey)) return;
    sendingRef.current.add(pendingKey);
    const originalDraft = draft, body = draft.trim();
    setError("");
    try {
      let op = pendingSendRef.current[pendingKey];
      if (!op || op.text !== body || op.version !== version) {
        op = { id: doc(collection(firestore, "chats", chatId, "messages")).id, text: body, version };
        pendingSendRef.current[pendingKey] = op;
      }
      const chatRef = doc(firestore, "chats", chatId);
      const messageRef = doc(firestore, "chats", chatId, "messages", op.id);
      await runTransaction(firestore, async tx => {
        if (authSessionRef.current !== session) throw new Error("Сесію змінено");
        const previous = await tx.get(messageRef);
        if (previous.exists()) {
          if (previous.data().senderId !== uid || previous.data().text !== body) throw new Error("Конфлікт ID повідомлення");
          return;
        }
        await tx.get(chatRef);
        if (authSessionRef.current !== session) throw new Error("Сесію змінено");
        tx.set(messageRef, { senderId: uid, text: body, createdAt: serverTimestamp() });
        tx.update(chatRef, { lastMessage: body, updatedAt: serverTimestamp() });
      });
      if (authSessionRef.current !== session) return;
      if (pendingSendRef.current[pendingKey]?.id === op.id) delete pendingSendRef.current[pendingKey];
      if ((draftVersionsRef.current[key] ?? 0) === version) {
        setDrafts(previous => authSessionRef.current === session && previous[key] === originalDraft ? { ...previous, [key]: "" } : previous);
      }
    } catch (e: any) {
      if (authSessionRef.current === session) setError("Не вдалося підтвердити надсилання. Повтори спробу: " + (e?.message ?? ""));
    } finally {
      sendingRef.current.delete(pendingKey);
    }
  };

  const sendDrops = async () => {
    if (dropTransferGuardRef.current) return;
    if (!user || !activeChat || !functionsClient) return;
    if (!dropTransferRestoreReady) { setError("Дочекайся відновлення незавершеного переказу або повтори відновлення."); return; }
    if (walletBalance === null) { setError("Гаманець Drops ще завантажується або недоступний."); return; }
    let transfer = pendingDropTransferRef.current;
    if (transfer && transfer.chatId !== activeChat.id) {
      setError("Заверши або повтори попередній переказ перед перемиканням чату."); return;
    }
    if (!transfer) {
      const amount = Number(dropAmount);
      if (!Number.isInteger(amount) || amount < 1 || amount > 5) {
        setError("Вкажи ціле число від 1 до 5 Drops."); return;
      }
      const transferId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
      transfer = { transferId, chatId: activeChat.id, amount };
      pendingDropTransferRef.current = transfer;
      setPendingDropTransfer(transfer);
    }
    dropTransferGuardRef.current = true;
    setDropTransferBusy(true); setError("");
    let callableStarted = false;
    let serverConfirmed = false;
    try {
      await AsyncStorage.setItem(pendingDropKey(user.uid), JSON.stringify(transfer));
      callableStarted = true;
      await httpsCallable(functionsClient, "transferDrops")(transfer);
      serverConfirmed = true;
      await AsyncStorage.removeItem(pendingDropKey(user.uid));
      pendingDropTransferRef.current = null;
      setPendingDropTransfer(null); setDropAmount("");
    } catch (e: any) {
      const code = typeof e?.code === "string" ? e.code : "";
      const terminal = ["functions/unauthenticated", "functions/invalid-argument", "functions/permission-denied", "functions/not-found", "functions/failed-precondition", "functions/already-exists"].includes(code);
      if (callableStarted && !serverConfirmed && terminal) {
        try {
          await AsyncStorage.removeItem(pendingDropKey(user.uid));
          pendingDropTransferRef.current = null;
          setPendingDropTransfer(null); setDropAmount("");
        } catch {
          setError("Переказ відхилено, але не вдалося очистити локальний запит. Перевір сховище та повтори.");
          return;
        }
      }
      setError(serverConfirmed
        ? "Переказ підтверджено, але не вдалося очистити локальний запит. Повтори той самий переказ для безпечного підтвердження."
        : callableStarted
          ? "Не вдалося переказати Drops: " + (e?.message ?? "Перевір з’єднання та повтори той самий запит.")
          : "Не вдалося зберегти локальний запит. Перевір вільне місце та повтори; переказ ще не надсилався.");
    } finally { dropTransferGuardRef.current = false; setDropTransferBusy(false); }
  };

  const configureVoicePeer = (callId: string, role: "caller" | "callee") => {
    if (!db) throw new Error("Firestore is unavailable.");
    const peer = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    const eventTarget = peer as unknown as VoicePeerEventTarget;
    peerConnectionRef.current = peer;
    const onIceCandidate = (event: RTCIceCandidateEvent<"icecandidate">) => {
      if (!event.candidate || !db) return;
      const candidate = event.candidate.toJSON();
      const path = role === "caller" ? "callerCandidates" : "calleeCandidates";
      const candidateRef = doc(collection(db, "calls", callId, path));
      void setDoc(candidateRef, {
        candidate: candidate.candidate ?? "",
        sdpMid: candidate.sdpMid ?? null,
        sdpMLineIndex: candidate.sdpMLineIndex ?? null,
        createdAt: serverTimestamp(),
      }).catch(() => setError("Не вдалося передати ICE-кандидат. Перевір з’єднання."));
    };
    const onConnectionStateChange = () => {
      if (peer.connectionState === "failed") {
        setError("Не вдалося встановити голосове з’єднання. Спробуй ще раз.");
        const session = voiceCallRef.current;
        if (session && db) void updateDoc(doc(db, "calls", session.id), { state: "ended", updatedAt: serverTimestamp() }).catch(() => undefined);
        releaseVoiceCall(session);
      }
    };
    eventTarget.addEventListener("icecandidate", onIceCandidate);
    eventTarget.addEventListener("connectionstatechange", onConnectionStateChange);
    peerEventCleanupRef.current = () => {
      eventTarget.removeEventListener("icecandidate", onIceCandidate);
      eventTarget.removeEventListener("connectionstatechange", onConnectionStateChange);
    };
    return peer;
  };

  const closeVoiceMedia = () => {
    callListenersRef.current.forEach(unsubscribe => unsubscribe());
    callListenersRef.current = [];
    const peer = peerConnectionRef.current;
    if (peer) {
      peerEventCleanupRef.current?.();
      peerEventCleanupRef.current = null;
      peer.close();
      peerConnectionRef.current = null;
    }
    localAudioStreamRef.current?.getTracks().forEach(track => track.stop());
    localAudioStreamRef.current = null;
    remoteCandidateQueueRef.current = [];
    setCallPeerReady(false); setCallMuted(false);
  };

  const cleanupVoiceCandidates = async (session: VoiceCallSession) => {
    if (!db) return;
    const path = session.role === "caller" ? "callerCandidates" : "calleeCandidates";
    try {
      const candidates = await getDocs(collection(db, "calls", session.id, path));
      await Promise.all(candidates.docs.map(candidate => deleteDoc(candidate.ref)));
    } catch { /* Candidate cleanup is best effort; terminal calls are no longer readable. */ }
  };

  const releaseVoiceCall = (session: VoiceCallSession | null) => {
    closeVoiceMedia();
    if (session) void cleanupVoiceCandidates(session);
    setVoiceCallSession(null);
  };

  const startVoiceCall = async () => {
    if (voiceCallSetupRef.current || !db || !user || !activeChat || voiceCallRef.current) return;
    const recipientUid = activeChat.members.find(member => member !== user.uid);
    if (activeChat.members.length !== 2 || !recipientUid) { setError("Голосові дзвінки доступні лише в особистому чаті."); return; }
    voiceCallSetupRef.current = true; setVoiceCallBusy(true);
    setError(""); setVoiceCallNotice("");
    let callRef: ReturnType<typeof doc> | null = null;
    try {
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      localAudioStreamRef.current = stream;
      const refCall = doc(collection(db, "calls"));
      callRef = refCall;
      const peer = configureVoicePeer(refCall.id, "caller");
      stream.getAudioTracks().forEach(track => peer.addTrack(track, stream));
      const offer = await peer.createOffer();
      const offerData = { type: offer.type, sdp: offer.sdp ?? "" };
      await setDoc(refCall, {
        chatId: activeChat.id, callerId: user.uid, calleeId: recipientUid,
        state: "ringing", offer: offerData,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(), expiresAt: new Date(Date.now() + 40000),
      });
      const session: VoiceCallSession = { id: refCall.id, chatId: activeChat.id, callerId: user.uid, calleeId: recipientUid, role: "caller", state: "ringing", offer: offerData };
      setVoiceCallSession(session);
      await peer.setLocalDescription(offer);
      if ((voiceCallRef.current as VoiceCallSession | null)?.id !== refCall.id) return;
      setCallPeerReady(true);
    } catch (e: any) {
      if (callRef && db) void updateDoc(callRef, { state: "ended", updatedAt: serverTimestamp() }).catch(() => undefined);
      closeVoiceMedia(); setVoiceCallSession(null);
      setError("Не вдалося розпочати дзвінок. Перевір дозвіл на мікрофон і спробуй ще раз: " + (e?.message ?? ""));
    } finally { voiceCallSetupRef.current = false; setVoiceCallBusy(false); }
  };

  const acceptVoiceCall = async () => {
    const session = voiceCallRef.current;
    if (voiceCallSetupRef.current || !db || !session || session.role !== "callee" || !session.offer) return;
    voiceCallSetupRef.current = true; setVoiceCallBusy(true);
    try {
      const snapshot = await getDoc(doc(db, "calls", session.id));
      if (!snapshot.exists() || snapshot.data().state !== "ringing") throw new Error("Дзвінок уже завершено.");
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      localAudioStreamRef.current = stream;
      const peer = configureVoicePeer(session.id, "callee");
      stream.getAudioTracks().forEach(track => peer.addTrack(track, stream));
      await peer.setRemoteDescription(session.offer);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await updateDoc(doc(db, "calls", session.id), {
        answer: { type: answer.type, sdp: answer.sdp ?? "" }, state: "active", updatedAt: serverTimestamp(),
      });
      setVoiceCallSession({ ...session, state: "active" });
      setCallPeerReady(true);
    } catch (e: any) {
      closeVoiceMedia();
      setError("Не вдалося прийняти дзвінок. Перевір дозвіл на мікрофон і спробуй ще раз: " + (e?.message ?? ""));
    } finally { voiceCallSetupRef.current = false; setVoiceCallBusy(false); }
  };

  const declineVoiceCall = async () => {
    const session = voiceCallRef.current;
    if (!db || !session) return;
    try { await updateDoc(doc(db, "calls", session.id), { state: "declined", updatedAt: serverTimestamp() }); }
    catch { setError("Не вдалося відхилити дзвінок. Перевір з’єднання."); }
    releaseVoiceCall(session);
  };

  const endVoiceCall = async () => {
    const session = voiceCallRef.current;
    if (!db || !session) return;
    const terminalState = session.role === "callee" && session.state === "ringing" ? "declined" : "ended";
    try { await updateDoc(doc(db, "calls", session.id), { state: terminalState, updatedAt: serverTimestamp() }); }
    catch { setError("Не вдалося завершити дзвінок на сервері; локальне аудіо зупинено."); }
    releaseVoiceCall(session);
  };

  const toggleCallMute = () => {
    const nextMuted = !callMuted;
    localAudioStreamRef.current?.getAudioTracks().forEach(track => { track.enabled = !nextMuted; });
    setCallMuted(nextMuted);
  };

  useEffect(() => {
    if (!user || !db) return;
    const callsQuery = query(collection(db, "calls"), where("calleeId", "==", user.uid));
    return onSnapshot(callsQuery, snapshot => {
      if (voiceCallRef.current) return;
      const invitation = snapshot.docs.find(call => call.data().state === "ringing");
      if (!invitation) return;
      const data = invitation.data();
      const expiry = data.expiresAt?.toMillis?.() ?? 0;
      if (expiry && expiry <= Date.now()) {
        void updateDoc(invitation.ref, { state: "declined", updatedAt: serverTimestamp() }).catch(() => undefined);
        return;
      }
      if (typeof data.chatId !== "string" || typeof data.callerId !== "string" || data.calleeId !== user.uid || !data.offer) return;
      setVoiceCallSession({ id: invitation.id, chatId: data.chatId, callerId: data.callerId, calleeId: user.uid, role: "callee", state: "ringing", offer: data.offer });
      setVoiceCallNotice("");
    }, () => setError("Не вдалося перевірити вхідні дзвінки."));
  }, [user?.uid]);

  useEffect(() => {
    if (!voiceCall || !db) return;
    const session = voiceCall;
    const peer = callPeerReady ? peerConnectionRef.current : null;
    let active = true;
    let remoteDescriptionSet = !!peer?.remoteDescription;
    const callRef = doc(db, "calls", session.id);
    const flushRemoteCandidates = async () => {
      if (!peer) return;
      const queued = remoteCandidateQueueRef.current.splice(0);
      for (const candidate of queued) await peer.addIceCandidate(new RTCIceCandidate(candidate));
    };
    const callUnsubscribe = onSnapshot(callRef, async snapshot => {
      if (!active || !snapshot.exists()) return;
      const data = snapshot.data();
      if (data.state === "declined" || data.state === "ended") {
        setVoiceCallNotice(data.state === "declined" ? "Дзвінок відхилено." : "Дзвінок завершено.");
        releaseVoiceCall(voiceCallRef.current?.id === session.id ? voiceCallRef.current : session);
        return;
      }
      if (peer && session.role === "caller" && data.state === "active" && data.answer && !remoteDescriptionSet) {
        try {
          await peer.setRemoteDescription(data.answer);
          remoteDescriptionSet = true;
          await flushRemoteCandidates();
        } catch { if (active) setError("Не вдалося встановити відповідь на дзвінок."); }
      }
      const current = voiceCallRef.current;
      if (current?.id === session.id && current.state !== data.state) setVoiceCallSession({ ...current, state: data.state });
    }, () => { if (active) setError("Втрачено сигналізацію дзвінка."); });
    const remoteRole = session.role === "caller" ? "calleeCandidates" : "callerCandidates";
    const candidateUnsubscribe = peer ? onSnapshot(collection(db, "calls", session.id, remoteRole), snapshot => {
      snapshot.docChanges().filter(change => change.type === "added").forEach(change => {
        const candidate = change.doc.data();
        const init = { candidate: candidate.candidate, sdpMid: candidate.sdpMid, sdpMLineIndex: candidate.sdpMLineIndex };
        if (!remoteDescriptionSet) remoteCandidateQueueRef.current.push(init);
        else void peer.addIceCandidate(new RTCIceCandidate(init)).catch(() => { if (active) setError("Не вдалося додати ICE-кандидат."); });
      });
    }, () => { if (active) setError("Не вдалося отримати ICE-кандидати."); }) : () => undefined;
    callListenersRef.current = [callUnsubscribe, candidateUnsubscribe];
    return () => {
      active = false;
      callUnsubscribe(); candidateUnsubscribe();
      callListenersRef.current = [];
    };
  }, [voiceCall?.id, callPeerReady]);

  useEffect(() => {
    if (!voiceCall || voiceCall.state !== "ringing" || !db) return;
    const firestore = db;
    const session = voiceCall;
    const timer = setTimeout(() => {
      const state = session.role === "caller" ? "ended" : "declined";
      void updateDoc(doc(firestore, "calls", session.id), { state, updatedAt: serverTimestamp() })
        .catch(() => setError("Не вдалося завершити дзвінок після тайм-ауту."));
      setVoiceCallNotice("Дзвінок завершився за тайм-аутом.");
      releaseVoiceCall(voiceCallRef.current?.id === session.id ? voiceCallRef.current : session);
    }, 40000);
    return () => clearTimeout(timer);
  }, [voiceCall?.id, voiceCall?.state]);

  const saveProfile = async () => {
    if (!db || !user || profileName.trim().length < 2) { setError("Ім’я має містити щонайменше 2 символи."); return; }
    setProfileBusy(true); setError("");
    try { await updateDoc(doc(db, "users", user.uid), { displayName: profileName.trim() }); }
    catch (e:any) { setError("Не вдалося зберегти профіль: " + (e?.message ?? "")); }
    finally { setProfileBusy(false); }
  };

  const clearTransientPasswords = () => {
    setCurrentPassword(""); setNewPassword(""); setConfirmNewPassword("");
  };

  const reauthenticatePasswordUser = async (account: User, passwordValue: string) => {
    if (!account.email || !account.providerData.some(provider => provider.providerId === "password")) {
      throw new Error("Зміни доступні для акаунта з входом за email і паролем.");
    }
    if (!passwordValue) throw new Error("Введи поточний пароль для підтвердження.");
    const credential = EmailAuthProvider.credential(account.email, passwordValue);
    await reauthenticateWithCredential(account, credential);
  };

  const changeAccountEmail = async () => {
    if (!user || !auth) return;
    const targetEmail = newEmail.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(targetEmail)) { setError("Введи коректну нову email-адресу."); clearTransientPasswords(); return; }
    if (targetEmail === user.email?.toLowerCase()) { setError("Це вже поточна email-адреса."); clearTransientPasswords(); return; }
    setProfileBusy(true); setError(""); setProfileStatus("");
    try {
      await reauthenticatePasswordUser(user, currentPassword);
      await verifyBeforeUpdateEmail(user, targetEmail);
      setNewEmail("");
      setProfileStatus("Посилання для підтвердження надіслано на нову email-адресу.");
    } catch (e: any) { setError("Не вдалося змінити email: " + (e?.message ?? "спробуй ще раз.")); }
    finally { clearTransientPasswords(); setProfileBusy(false); }
  };

  const changeAccountPassword = async () => {
    if (!user || !auth) return;
    if (newPassword.length < 6) { setError("Новий пароль має містити щонайменше 6 символів."); clearTransientPasswords(); return; }
    if (newPassword !== confirmNewPassword) { setError("Нові паролі не збігаються."); clearTransientPasswords(); return; }
    setProfileBusy(true); setError(""); setProfileStatus("");
    try {
      await reauthenticatePasswordUser(user, currentPassword);
      await updatePassword(user, newPassword);
      setProfileStatus("Пароль оновлено.");
    } catch (e: any) { setError("Не вдалося змінити пароль: " + (e?.message ?? "спробуй ще раз.")); }
    finally { clearTransientPasswords(); setProfileBusy(false); }
  };

  const removeAvatar = async () => {
    if (!user || !db || !storage || avatarPath !== `avatars/${user.uid}/avatar`) {
      setError("Фото профілю зараз недоступне для видалення."); return;
    }
    setProfileBusy(true); setError(""); setProfileStatus("");
    try {
      await reauthenticatePasswordUser(user, currentPassword);
      try { await deleteObject(ref(storage, avatarPath)); }
      catch (e: any) { if (e?.code !== "storage/object-not-found") throw e; }
      await updateDoc(doc(db, "users", user.uid), { avatarPath: deleteField() });
      setAvatarPath(""); setAvatarUrl("");
      setProfileStatus("Фото профілю видалено.");
    } catch (e: any) {
      setAvatarUrl("");
      setError("Не вдалося завершити видалення фото. Натисни «Видалити фото» ще раз, щоб повторити: " + (e?.message ?? ""));
    } finally { clearTransientPasswords(); setProfileBusy(false); }
  };

  const checkForAppUpdate = async () => {
    if (!Updates.isEnabled) {
      setUpdateReady(false); setUpdateStatus("OTA-оновлення недоступні в цій версії застосунку."); return;
    }
    setUpdateBusy(true); setUpdateReady(false); setUpdateStatus("Перевіряємо оновлення…");
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable && !check.isRollBackToEmbedded) {
        setUpdateStatus("Зараз доступних оновлень немає."); return;
      }
      setUpdateStatus("Завантажуємо оновлення…");
      const result = await Updates.fetchUpdateAsync();
      if (!result.isNew && !result.isRollBackToEmbedded) {
        setUpdateStatus("Немає нового завантаженого оновлення для перезапуску."); return;
      }
      setUpdateReady(true); setUpdateStatus("Оновлення завантажено. Перезапусти застосунок, щоб застосувати його.");
    } catch (e: any) {
      setUpdateStatus("Не вдалося перевірити або завантажити оновлення: " + (e?.message ?? "спробуй ще раз."));
    } finally { setUpdateBusy(false); }
  };

  const reloadWithAppUpdate = async () => {
    if (!Updates.isEnabled || !updateReady) return;
    setUpdateBusy(true); setUpdateStatus("Перезапускаємо застосунок…");
    try { await Updates.reloadAsync(); }
    catch (e: any) { setUpdateStatus("Не вдалося перезапустити застосунок: " + (e?.message ?? "спробуй ще раз.")); }
    finally { setUpdateBusy(false); }
  };

  const chooseAvatar = async () => {
    if (!user || !db || !storage) { setError("Firebase Storage зараз недоступний."); return; }
    setError("");
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { setError("Дозволь доступ до фото, щоб вибрати аватар."); return; }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.9
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const mimeType = asset.mimeType?.toLowerCase();
      if (!mimeType || !["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        setError("Вибери зображення у форматі JPEG, PNG або WebP."); return;
      }
      if (typeof asset.fileSize !== "number" || asset.fileSize >= 5 * 1024 * 1024) {
        setError("Розмір зображення має бути менше 5 МіБ."); return;
      }
      setProfileBusy(true);
      const response = await fetch(asset.uri);
      if (!response.ok) throw new Error("Не вдалося прочитати вибране зображення.");
      const imageBlob = await response.blob();
      if (imageBlob.size >= 5 * 1024 * 1024) throw new Error("Розмір зображення має бути менше 5 МіБ.");
      const path = `avatars/${user.uid}/avatar`;
      await uploadBytes(ref(storage, path), imageBlob, { contentType: mimeType });
      await updateDoc(doc(db, "users", user.uid), { avatarPath: path });
      setAvatarPath(path);
    } catch (e: any) {
      setError("Не вдалося оновити фото профілю: " + (e?.message ?? "спробуй ще раз."));
    } finally { setProfileBusy(false); }
  };

  const signOutNow = async () => {
    if (!auth) return;
    if (voiceCallRef.current) await endVoiceCall();
    const registration = pushRegistrationRef.current;
    if (registration) await registration;
    const tokenToRevoke = pushTokenRef.current;
    if (user && db && tokenToRevoke) {
      try { await deleteDoc(doc(db, "users", user.uid, "pushTokens", tokenToRevoke)); }
      catch { setError("Не вдалося відкликати push-токен. Перевір з’єднання та спробуй вийти ще раз."); return; }
    }
    await signOut(auth); pushTokenRef.current = ""; setActiveChat(null); setTab("Чати");
  };
  const otherUid = (chat: ChatItem) => chat.members.find(id => id !== user?.uid) ?? "";
  const otherName = (chat: ChatItem) => chat.memberNames?.[otherUid(chat)] ?? "Користувач";

  if (loading) return <SafeAreaView style={{ flex:1, backgroundColor:C.bg, justifyContent:"center", alignItems:"center" }}><ActivityIndicator color={C.white} size="large" /></SafeAreaView>;

  return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg} />
    {!firebaseReady ? <ScrollView contentContainerStyle={{ padding:24, flexGrow:1, justifyContent:"center" }}>
      <View style={{ alignItems:"center", marginBottom:25 }}><View style={{ width:94,height:94,borderRadius:30,backgroundColor:C.green,alignItems:"center",justifyContent:"center" }}><Boat size={70}/></View><Text style={{ color:C.white,fontSize:34,fontWeight:"900",marginTop:16 }}>Blinging</Text></View>
      <View style={{ backgroundColor:C.panel,padding:20,borderRadius:20 }}><Text style={{ color:C.white,fontSize:18,fontWeight:"800" }}>Потрібне підключення Firebase</Text><Text style={{ color:C.muted,lineHeight:21,marginTop:10 }}>Код реєстрації та чатів уже підготовлений. Щоб тестувальники могли створювати акаунти й писати одне одному, додай конфігурацію Firebase у файл .env.</Text><Text style={{ color:C.accent,marginTop:12 }}>Дивись .env.example та README_UA.txt у репозиторії.</Text></View>
    </ScrollView> : !user ? <KeyboardAvoidingView style={{ flex:1 }} behavior={Platform.OS==="ios"?"padding":undefined}><ScrollView contentContainerStyle={{ padding:24,paddingTop:42,flexGrow:1,justifyContent:"center" }}>
      <View style={{ alignItems:"center",marginBottom:26 }}><View style={{ width:86,height:86,borderRadius:28,backgroundColor:C.green,alignItems:"center",justifyContent:"center" }}><Boat size={64}/></View><Text style={{ color:C.white,fontSize:34,fontWeight:"900",marginTop:14 }}>Blinging</Text><Text style={{ color:C.muted,marginTop:7 }}>Тестова версія для твоєї команди</Text></View>
      <View style={{ backgroundColor:C.panel,padding:18,borderRadius:20 }}>
        <View style={{ flexDirection:"row",gap:8 }}>{(["Вхід","Реєстрація"] as const).map(x=><Pressable key={x} onPress={()=>{setMode(x);setError("");}} style={{ flex:1,padding:12,borderRadius:12,backgroundColor:mode===x?C.green:"transparent",alignItems:"center" }}><Text style={{ color:C.white,fontWeight:"800" }}>{x}</Text></Pressable>)}</View>
        {mode==="Реєстрація" && <><Field value={displayName} onChangeText={setDisplayName} placeholder="Твоє ім’я" autoCapitalize="words"/><Field value={username} onChangeText={setUsername} placeholder="@username (унікальний)"/></>}
        <Field value={email} onChangeText={setEmail} placeholder="Email" keyboardType="email-address"/>
        <Field value={password} onChangeText={setPassword} placeholder="Пароль (від 6 символів)" secure/>
        <Action title={busy?"Зачекай…":mode==="Вхід"?"Увійти":"Створити акаунт"} onPress={registerOrLogin} disabled={busy}/>
        <Text style={{ color:C.muted,fontSize:11,lineHeight:17,marginTop:13,textAlign:"center" }}>Тестова реєстрація за email. Використовуй окремий тестовий пароль, не пароль від особистої пошти.</Text>
      </View>
      {!!error && <Text style={{ color:"#FF9C9C",marginTop:14,textAlign:"center" }}>{error}</Text>}
    </ScrollView></KeyboardAvoidingView> : missingProfileUid === user.uid ? <KeyboardAvoidingView style={{ flex:1 }} behavior={Platform.OS==="ios"?"padding":undefined}>
      <ScrollView contentContainerStyle={{ padding:24, flexGrow:1, justifyContent:"center" }} keyboardShouldPersistTaps="handled">
        <Text style={{ color:C.white, fontSize:24, fontWeight:"900", marginBottom:12 }}>Заверши профіль</Text>
        <Text style={{ color:C.muted, marginBottom:16 }}>Акаунт створено, але профіль не збережено. Вкажи ім'я та @username.</Text>
        <Field value={recoveryName} onChangeText={setRecoveryName} placeholder="Твоє ім'я" autoCapitalize="words"/>
        <Field value={recoveryUsername} onChangeText={setRecoveryUsername} placeholder="@username (унікальний)" autoCapitalize="none"/>
        <Action title={busy || recoveryBusy ? "Зачекай..." : "Зберегти профіль"} onPress={completeProfile} disabled={busy || recoveryBusy}/>
        <Action title="Вийти з акаунта" onPress={signOutNow} secondary/>
        {!!error && <Text style={{ color:"#FF99C9", marginTop:14, textAlign:"center" }}>{error}</Text>}
      </ScrollView>
    </KeyboardAvoidingView> : <KeyboardAvoidingView style={{ flex:1 }} behavior={Platform.OS==="ios"?"padding":undefined}>
      <ScrollView contentContainerStyle={{ padding:18,paddingBottom:24 }} keyboardShouldPersistTaps="handled">
        {!!voiceCallNotice && <Text style={{ color:C.muted,textAlign:"center",marginBottom:12 }}>{voiceCallNotice}</Text>}
        {!!voiceCall && <View style={{ backgroundColor:C.panel,padding:14,borderRadius:16,marginBottom:14 }}>
          <Text style={{ color:C.white,fontWeight:"800",fontSize:16 }}>{voiceCall.role==="callee" && voiceCall.state==="ringing"?"Вхідний голосовий дзвінок":voiceCall.state==="active"?"Голосовий дзвінок триває":"Виклик абонента…"}</Text>
          {voiceCall.role==="callee" && voiceCall.state==="ringing" ? <View style={{ flexDirection:"row",gap:8 }}><View style={{ flex:1 }}><Action title={voiceCallBusy?"Підключення…":"Прийняти"} onPress={acceptVoiceCall} disabled={voiceCallBusy}/></View><View style={{ flex:1 }}><Action title="Відхилити" onPress={declineVoiceCall} secondary disabled={voiceCallBusy}/></View></View>
            : voiceCall.state==="active" ? <View style={{ flexDirection:"row",gap:8 }}><View style={{ flex:1 }}><Action title={callMuted?"Увімкнути мікрофон":"Вимкнути мікрофон"} onPress={toggleCallMute} secondary/></View><View style={{ flex:1 }}><Action title="Завершити дзвінок" onPress={endVoiceCall}/></View></View>
              : <Action title="Скасувати дзвінок" onPress={endVoiceCall} secondary/>}
        </View>}
        {activeChat ? <>
          <Header title={otherName(activeChat)} back={()=>setActiveChat(null)}/>
          <Text style={{ color:C.muted,marginBottom:14,fontSize:12 }}>Приватний чат · Blinging</Text>
          <Action title={voiceCallBusy?"Підключення…":"☎  Голосовий дзвінок"} onPress={startVoiceCall} disabled={!!voiceCall || voiceCallBusy}/>
          {messages.length===0 && <Text style={{ color:C.muted,textAlign:"center",marginTop:50 }}>Почніть розмову 👋</Text>}
          {messages.map(m=><View key={m.id} style={{ alignSelf:m.senderId===user.uid?"flex-end":"flex-start",maxWidth:"86%",backgroundColor:m.senderId===user.uid?C.green:C.panel,borderRadius:16,padding:12,marginBottom:8 }}><Text style={{ color:C.white,fontSize:15 }}>{m.type==="drop_transfer"?`${m.senderId===user.uid?"Надіслано":"Отримано"} ${m.amount} Drops`:m.text}</Text></View>)}
        </> : <>
          <Header title={tab==="Чати"?"Повідомлення":tab}/>
          {tab==="Чати" && <>
            <Text style={{ color:C.muted,marginBottom:12 }}>Твій акаунт: @{profileUsername}</Text>
            {chats.length===0 && <View style={{ backgroundColor:C.panel,padding:18,borderRadius:17 }}><Text style={{ color:C.white,fontWeight:"700",fontSize:17 }}>Чатів поки немає</Text><Text style={{ color:C.muted,marginTop:7 }}>Перейди в «Пошук», введи @username тестувальника та почни розмову.</Text></View>}
            {chats.map(c=><Pressable key={c.id} onPress={()=>setActiveChat(c)} style={{ backgroundColor:C.panel,padding:15,borderRadius:16,marginBottom:9,flexDirection:"row",alignItems:"center",gap:12 }}><View style={{ width:46,height:46,borderRadius:15,backgroundColor:C.panel2,alignItems:"center",justifyContent:"center" }}><Text style={{ color:C.white,fontWeight:"900",fontSize:18 }}>{otherName(c).slice(0,1).toUpperCase()}</Text></View><View style={{ flex:1 }}><Text style={{ color:C.white,fontWeight:"800",fontSize:16 }}>{otherName(c)}</Text><Text numberOfLines={1} style={{ color:C.muted,marginTop:4 }}>{c.lastMessage||"Напиши перше повідомлення"}</Text></View><Text style={{ color:C.muted,fontSize:20 }}>›</Text></Pressable>)}
          </>}
          {tab==="Пошук" && <View style={{ backgroundColor:C.panel,padding:17,borderRadius:18 }}><Text style={{ color:C.white,fontWeight:"800",fontSize:18 }}>Знайти тестувальника</Text><Text style={{ color:C.muted,marginTop:6 }}>Поки пошук працює за точним @username.</Text><Field value={searchName} onChangeText={setSearchName} placeholder="@username людини"/><Action title={busy?"Шукаю…":"Знайти"} onPress={findPerson} disabled={busy}/>{!!foundUid && <View style={{ marginTop:16,padding:14,backgroundColor:C.panel2,borderRadius:14 }}><Text style={{ color:C.white,fontWeight:"800" }}>{foundName}</Text><Text style={{ color:C.muted,marginTop:4 }}>@{searchName.replace(/^@/,"")}</Text><Action title="Написати повідомлення" onPress={()=>startChat(foundUid,foundName)} disabled={busy}/></View>}</View>}
          {tab==="Дзвінки" && <View style={{ backgroundColor:C.panel,padding:18,borderRadius:18 }}><Text style={{ color:C.white,fontSize:18,fontWeight:"800" }}>Дзвінки</Text><Text style={{ color:C.muted,lineHeight:21,marginTop:8 }}>Голосові та відеодзвінки ще в розробці. Вони з’являться після підключення WebRTC і серверної сигналізації.</Text></View>}
          {tab==="Стрічка" && <View style={{ backgroundColor:C.panel,padding:18,borderRadius:18 }}><Text style={{ color:C.white,fontSize:18,fontWeight:"800" }}>Стрічка</Text><Text style={{ color:C.muted,lineHeight:21,marginTop:8 }}>Публікації та короткі відео — наступний етап тестування.</Text></View>}
          {tab==="Профіль" && <View style={{ backgroundColor:C.panel,padding:18,borderRadius:18 }}>
            <View style={{ width:66,height:66,borderRadius:22,backgroundColor:C.panel2,alignItems:"center",justifyContent:"center",overflow:"hidden" }}>{avatarUrl ? <Image source={{ uri:avatarUrl }} style={{ width:66,height:66 }} /> : <Text style={{ color:C.white,fontSize:26,fontWeight:"900" }}>{profileName.slice(0,1).toUpperCase()}</Text>}</View>
            <Text style={{ color:C.white,fontWeight:"900",fontSize:20,marginTop:12 }}>{profileName}</Text>
            <Text style={{ color:C.muted,marginTop:4 }}>@{profileUsername}</Text>
            <Text style={{ color:C.accent,fontWeight:"800",marginTop:12 }}>Баланс: {walletBalance === null ? "завантаження…" : `${walletBalance} Drops`}</Text>
            <Action title={profileBusy?"Завантаження…":"Змінити фото профілю"} onPress={chooseAvatar} disabled={profileBusy}/>
            {!!avatarPath && <><Field value={currentPassword} onChangeText={setCurrentPassword} placeholder="Поточний пароль для підтвердження" secure/><Action title={profileBusy?"Видалення…":"Видалити фото профілю"} onPress={removeAvatar} secondary disabled={profileBusy}/></>}
            <Field value={profileName} onChangeText={setProfileName} placeholder="Ім’я для показу" autoCapitalize="words"/>
            <Action title={profileBusy?"Збереження…":"Зберегти ім’я"} onPress={saveProfile} disabled={profileBusy}/>
            <Text style={{ color:C.muted,fontSize:13,marginTop:20 }}>Поточний email: {user.email ?? "не вказаний"}</Text>
            <Field value={newEmail} onChangeText={setNewEmail} placeholder="Нова email-адреса" keyboardType="email-address"/>
            <Field value={currentPassword} onChangeText={setCurrentPassword} placeholder="Поточний пароль для підтвердження" secure/>
            <Action title={profileBusy?"Надсилання…":"Змінити email"} onPress={changeAccountEmail} disabled={profileBusy}/>
            <Field value={newPassword} onChangeText={setNewPassword} placeholder="Новий пароль (від 6 символів)" secure/>
            <Field value={confirmNewPassword} onChangeText={setConfirmNewPassword} placeholder="Підтвердь новий пароль" secure/>
            <Action title={profileBusy?"Оновлення…":"Змінити пароль"} onPress={changeAccountPassword} disabled={profileBusy}/>
            {!!profileStatus && <Text style={{ color:"#A8E6CF",marginTop:14,textAlign:"center" }}>{profileStatus}</Text>}
            <Text style={{ color:C.white,fontWeight:"800",fontSize:16,marginTop:24 }}>Оновлення застосунку</Text>
            <Text style={{ color:C.muted,fontSize:12,lineHeight:18,marginTop:5 }}>Перевір доступну версію для цього каналу та runtime.</Text>
            <Action title={updateBusy?"Перевіряємо…":"Перевірити оновлення"} onPress={checkForAppUpdate} disabled={updateBusy}/>
            {updateReady && <Action title={updateBusy?"Перезапуск…":"Перезапустити з оновленням"} onPress={reloadWithAppUpdate} secondary disabled={updateBusy}/>} 
            {!!updateStatus && <Text style={{ color:updateStatus.startsWith("Не вдалося")?"#FF9C9C":C.muted,fontSize:12,lineHeight:18,marginTop:10 }}>{updateStatus}</Text>}
            <Action title="Вийти з акаунта" onPress={signOutNow} secondary/>
          </View>}
        </>}
      </ScrollView>
      {activeChat ? <View style={{ padding:11,borderTopWidth:1,borderColor:C.line,gap:8 }}>
        {!dropTransferRestoreReady && <Pressable onPress={()=>setDropRestoreAttempt(attempt=>attempt+1)} style={{ padding:8,backgroundColor:C.panel2,borderRadius:10 }}><Text style={{ color:C.white,textAlign:"center",fontSize:12 }}>Відновлення незавершеного переказу… · Повторити відновлення</Text></Pressable>}
        <View style={{ flexDirection:"row",alignItems:"center",gap:8 }}>
          <Text style={{ color:C.muted,fontSize:12 }}>Баланс: {walletBalance === null ? "…" : `${walletBalance} Drops`}</Text>
          <TextInput value={dropAmount} onChangeText={value=>setDropAmount(value.replace(/[^0-9]/g,""))} editable={!pendingDropTransfer && !dropTransferBusy} placeholder="1–5" placeholderTextColor={C.muted} keyboardType="number-pad" style={{ width:74,backgroundColor:C.panel,borderRadius:12,padding:10,color:C.white,textAlign:"center" }}/>
          <Pressable disabled={dropTransferBusy || !dropTransferRestoreReady} onPress={sendDrops} style={{ backgroundColor:C.panel2,borderRadius:12,padding:11,opacity:dropTransferBusy || !dropTransferRestoreReady?0.5:1 }}><Text style={{ color:C.white,fontWeight:"800",fontSize:12 }}>{!dropTransferRestoreReady?"Відновлення…":dropTransferBusy?"Надсилання…":pendingDropTransfer?`Повторити ${pendingDropTransfer.amount}`:"Надіслати Drops"}</Text></Pressable>
        </View>
        <View style={{ flexDirection:"row",gap:8 }}><TextInput value={draft} onChangeText={setDraft} placeholder="Повідомлення…" placeholderTextColor={C.muted} multiline style={{ flex:1,maxHeight:110,backgroundColor:C.panel,borderRadius:14,paddingHorizontal:14,paddingVertical:10,color:C.white }}/><Pressable onPress={sendMessage} style={{ backgroundColor:C.green,borderRadius:14,paddingHorizontal:18,justifyContent:"center" }}><Text style={{ color:C.white,fontWeight:"900",fontSize:18 }}>➤</Text></Pressable></View>
      </View> : <View style={{ flexDirection:"row",paddingHorizontal:5,paddingTop:9,paddingBottom:10,borderTopWidth:1,borderColor:C.line }}>{tabs.map(t=><Pressable key={t} onPress={()=>setTab(t)} style={{ flex:1,alignItems:"center",paddingVertical:7 }}><Text style={{ fontSize:18,color:tab===t?C.white:C.muted }}>{t==="Чати"?"▤":t==="Дзвінки"?"☎":t==="Стрічка"?"◉":t==="Пошук"?"⌕":"●"}</Text><Text style={{ fontSize:10,color:tab===t?C.white:C.muted,marginTop:4,fontWeight:tab===t?"800":"500" }}>{t}</Text></Pressable>)}</View>}
      {!!error && <Pressable onPress={()=>setError("")} style={{ backgroundColor:"#442626",padding:9 }}><Text style={{ color:"#FFD0D0",textAlign:"center",fontSize:12 }}>{error}  ×</Text></Pressable>}
    </KeyboardAvoidingView>}
  </SafeAreaView>;
}
