import React, { useEffect, useState } from "react";
import { SafeAreaView, View, Text, TextInput, Pressable, ScrollView, StatusBar, KeyboardAvoidingView, Platform, ActivityIndicator } from "react-native";
import Svg, { Path } from "react-native-svg";
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, User } from "firebase/auth";
import { addDoc, collection, doc, getDoc, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { auth, db, firebaseReady } from "./src/firebase";

const C = { bg: "#071A17", panel: "#102923", panel2: "#15362E", white: "#F4F7F5", muted: "#9CB3AA", line: "#25483E", green: "#0A5B48", accent: "#8A7CF0" };
type Tab = "Чати" | "Дзвінки" | "Стрічка" | "Пошук" | "Профіль";
type ChatItem = { id: string; members: string[]; memberNames: Record<string,string>; lastMessage?: string; updatedAt?: any };
type MessageItem = { id: string; senderId: string; text: string; createdAt?: any };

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
  const [draft, setDraft] = useState("");
  const [searchName, setSearchName] = useState("");
  const [foundName, setFoundName] = useState("");
  const [foundUid, setFoundUid] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileUsername, setProfileUsername] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const tabs: Tab[] = ["Чати", "Дзвінки", "Стрічка", "Пошук", "Профіль"];

  useEffect(() => {
    if (!auth) { setLoading(false); return; }
    return onAuthStateChanged(auth, u => { setUser(u); setLoading(false); });
  }, []);

  useEffect(() => {
    if (!user || !db) { setChats([]); return; }
    const q = query(collection(db, "chats"), where("members", "array-contains", user.uid));
    return onSnapshot(q, snap => setChats(snap.docs.map(d => ({ id: d.id, ...d.data() } as ChatItem))), e => setError("Не вдалося завантажити чати: " + e.message));
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !db || !activeChat) { setMessages([]); return; }
    const q = query(collection(db, "chats", activeChat.id, "messages"), orderBy("createdAt", "asc"));
    return onSnapshot(q, snap => setMessages(snap.docs.map(d => ({ id: d.id, ...d.data() } as MessageItem))), e => setError("Помилка повідомлень: " + e.message));
  }, [user?.uid, activeChat?.id]);

  useEffect(() => {
    if (!user || !db) return;
    const unsub = onSnapshot(doc(db, "users", user.uid), snap => {
      const data = snap.data();
      if (data) { setProfileName(data.displayName ?? ""); setProfileUsername(data.username ?? ""); }
    });
    return unsub;
  }, [user?.uid]);

  const registerOrLogin = async () => {
    if (!auth || !db) return;
    setError("");
    if (!email.trim() || password.length < 6) { setError("Вкажи email і пароль щонайменше з 6 символів."); return; }
    setBusy(true);
    try {
      if (mode === "Вхід") {
        await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      } else {
        const cleanUsername = username.trim().toLowerCase().replace(/^@/, "");
        if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) throw new Error("Username: 3–20 символів, лише латинські літери, цифри та _.");
        if (displayName.trim().length < 2) throw new Error("Вкажи ім’я довжиною щонайменше 2 символи.");
        const credential = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        await runTransaction(db, async tx => {
          const nameRef = doc(db, "usernames", cleanUsername);
          const nameSnap = await tx.get(nameRef);
          if (nameSnap.exists()) throw new Error("Цей @username вже зайнятий.");
          tx.set(nameRef, { uid: credential.user.uid });
          tx.set(doc(db, "users", credential.user.uid), {
            uid: credential.user.uid, email: email.trim().toLowerCase(),
            displayName: displayName.trim(), username: cleanUsername, createdAt: serverTimestamp()
          });
        });
      }
    } catch (e: any) {
      setError(e?.message?.replace("Firebase: ", "") ?? "Не вдалося виконати дію.");
    } finally { setBusy(false); }
  };

  const findPerson = async () => {
    if (!db || !user) return;
    setError(""); setFoundUid(""); setFoundName("");
    const handle = searchName.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_]{3,20}$/.test(handle)) { setError("Введи точний @username (від 3 до 20 символів)."); return; }
    setBusy(true);
    try {
      const index = await getDoc(doc(db, "usernames", handle));
      if (!index.exists()) throw new Error("Користувача з таким @username не знайдено.");
      const uid = index.data().uid as string;
      if (uid === user.uid) throw new Error("Це твій власний профіль.");
      const profile = await getDoc(doc(db, "users", uid));
      if (!profile.exists()) throw new Error("Профіль поки недоступний.");
      setFoundUid(uid); setFoundName(profile.data().displayName ?? handle);
    } catch (e:any) { setError(e?.message ?? "Помилка пошуку."); }
    finally { setBusy(false); }
  };

  const startChat = async (otherUid: string, otherName: string) => {
    if (!db || !user) return;
    setError(""); setBusy(true);
    try {
      const members = [user.uid, otherUid].sort();
      const chatId = members.join("_");
      const ref = doc(db, "chats", chatId);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        await setDoc(ref, {
          members,
          memberNames: { [user.uid]: profileName || user.email || "Я", [otherUid]: otherName },
          createdAt: serverTimestamp(), lastMessage: "", updatedAt: serverTimestamp()
        });
      }
      const chatData = (await getDoc(ref)).data()!;
      setActiveChat({ id: chatId, ...chatData } as ChatItem);
      setTab("Чати"); setFoundUid(""); setSearchName("");
    } catch (e:any) { setError("Не вдалося відкрити чат: " + (e?.message ?? "")); }
    finally { setBusy(false); }
  };

  const sendMessage = async () => {
    if (!db || !user || !activeChat || !draft.trim()) return;
    const text = draft.trim();
    setDraft(""); setError("");
    try {
      await addDoc(collection(db, "chats", activeChat.id, "messages"), { senderId: user.uid, text, createdAt: serverTimestamp() });
      await updateDoc(doc(db, "chats", activeChat.id), { lastMessage: text, updatedAt: serverTimestamp() });
    } catch (e:any) { setDraft(text); setError("Не вдалося надіслати: " + (e?.message ?? "")); }
  };

  const saveProfile = async () => {
    if (!db || !user || profileName.trim().length < 2) { setError("Ім’я має містити щонайменше 2 символи."); return; }
    setProfileBusy(true); setError("");
    try { await updateDoc(doc(db, "users", user.uid), { displayName: profileName.trim() }); }
    catch (e:any) { setError("Не вдалося зберегти профіль: " + (e?.message ?? "")); }
    finally { setProfileBusy(false); }
  };

  const signOutNow = async () => { if (auth) { await signOut(auth); setActiveChat(null); setTab("Чати"); } };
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
    </ScrollView></KeyboardAvoidingView> : <KeyboardAvoidingView style={{ flex:1 }} behavior={Platform.OS==="ios"?"padding":undefined}>
      <ScrollView contentContainerStyle={{ padding:18,paddingBottom:24 }} keyboardShouldPersistTaps="handled">
        {activeChat ? <>
          <Header title={otherName(activeChat)} back={()=>setActiveChat(null)}/>
          <Text style={{ color:C.muted,marginBottom:14,fontSize:12 }}>Приватний чат · Blinging</Text>
          {messages.length===0 && <Text style={{ color:C.muted,textAlign:"center",marginTop:50 }}>Почніть розмову 👋</Text>}
          {messages.map(m=><View key={m.id} style={{ alignSelf:m.senderId===user.uid?"flex-end":"flex-start",maxWidth:"86%",backgroundColor:m.senderId===user.uid?C.green:C.panel,borderRadius:16,padding:12,marginBottom:8 }}><Text style={{ color:C.white,fontSize:15 }}>{m.text}</Text></View>)}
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
          {tab==="Профіль" && <View style={{ backgroundColor:C.panel,padding:18,borderRadius:18 }}><View style={{ width:66,height:66,borderRadius:22,backgroundColor:C.panel2,alignItems:"center",justifyContent:"center" }}><Text style={{ color:C.white,fontSize:26,fontWeight:"900" }}>{profileName.slice(0,1).toUpperCase()}</Text></View><Text style={{ color:C.white,fontWeight:"900",fontSize:20,marginTop:12 }}>{profileName}</Text><Text style={{ color:C.muted,marginTop:4 }}>@{profileUsername}</Text><Field value={profileName} onChangeText={setProfileName} placeholder="Ім’я для показу" autoCapitalize="words"/><Action title={profileBusy?"Збереження…":"Зберегти ім’я"} onPress={saveProfile} disabled={profileBusy}/><Action title="Вийти з акаунта" onPress={signOutNow} secondary/></View>}
        </>}
      </ScrollView>
      {activeChat ? <View style={{ flexDirection:"row",padding:11,borderTopWidth:1,borderColor:C.line,gap:8 }}><TextInput value={draft} onChangeText={setDraft} placeholder="Повідомлення…" placeholderTextColor={C.muted} multiline style={{ flex:1,maxHeight:110,backgroundColor:C.panel,borderRadius:14,paddingHorizontal:14,paddingVertical:10,color:C.white }}/><Pressable onPress={sendMessage} style={{ backgroundColor:C.green,borderRadius:14,paddingHorizontal:18,justifyContent:"center" }}><Text style={{ color:C.white,fontWeight:"900",fontSize:18 }}>➤</Text></Pressable></View> : <View style={{ flexDirection:"row",paddingHorizontal:5,paddingTop:9,paddingBottom:10,borderTopWidth:1,borderColor:C.line }}>{tabs.map(t=><Pressable key={t} onPress={()=>setTab(t)} style={{ flex:1,alignItems:"center",paddingVertical:7 }}><Text style={{ fontSize:18,color:tab===t?C.white:C.muted }}>{t==="Чати"?"▤":t==="Дзвінки"?"☎":t==="Стрічка"?"◉":t==="Пошук"?"⌕":"●"}</Text><Text style={{ fontSize:10,color:tab===t?C.white:C.muted,marginTop:4,fontWeight:tab===t?"800":"500" }}>{t}</Text></Pressable>)}</View>}
      {!!error && <Pressable onPress={()=>setError("")} style={{ backgroundColor:"#442626",padding:9 }}><Text style={{ color:"#FFD0D0",textAlign:"center",fontSize:12 }}>{error}  ×</Text></Pressable>}
    </KeyboardAvoidingView>}
  </SafeAreaView>;
}
