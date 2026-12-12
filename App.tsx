import React, { useEffect, useRef, useState } from "react";
import { SafeAreaView, View, Text, TextInput, Pressable, ScrollView, StatusBar, KeyboardAvoidingView, Platform, ActivityIndicator } from "react-native";
import Svg, { Path } from "react-native-svg";
import AsyncStorage from "@react-native-async-storage/async-storage";

const C = { bg: "#071A17", panel: "#102923", panel2: "#15362E", white: "#F4F7F5", muted: "#9CB3AA", line: "#25483E", green: "#0A5B48", accent: "#8A7CF0" };
const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
const TOKEN_KEY = "blinging_token";
const USER_KEY = "blinging_user";

type Tab = "Чати" | "Дзвінки" | "Стрічка" | "Пошук" | "Профіль";
type AppUser = { id: string; username: string; email: string; displayName: string };
type ChatItem = { id: string; other_user: { id: string; username: string; displayName: string }; last_message?: { content: string; senderId: string; createdAt?: string } | null };
type MessageItem = { id: string; senderId: string; text: string; createdAt?: string };

async function apiRequest(path: string, options: RequestInit = {}, token?: string) {
  if (!API_URL) throw new Error("Не задано адресу API. Додай EXPO_PUBLIC_API_URL у .env у корені проєкту.");
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(options.headers as Record<string, string> ?? {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || "Помилка з’єднання із сервером.");
  return data;
}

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
  const [user, setUser] = useState<AppUser | null>(null);
  const [token, setToken] = useState("");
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
  const messagesScrollRef = useRef<ScrollView>(null);
  const [draft, setDraft] = useState("");
  const [searchName, setSearchName] = useState("");
  const [foundName, setFoundName] = useState("");
  const [foundUid, setFoundUid] = useState("");
  const [profileName, setProfileName] = useState("");
  const [profileUsername, setProfileUsername] = useState(user?.username ?? "");
  const [profileBusy] = useState(false);
  const tabs: Tab[] = ["Чати", "Дзвінки", "Стрічка", "Пошук", "Профіль"];

  useEffect(() => {
    let mounted = true;
    const restore = async () => {
      if (!API_URL) { if (mounted) setLoading(false); return; }
      try {
        const savedToken = await AsyncStorage.getItem(TOKEN_KEY);
        const savedUser = await AsyncStorage.getItem(USER_KEY);
        if (savedToken && savedUser) {
          await apiRequest("/protected", {}, savedToken);
          const parsed = JSON.parse(savedUser) as AppUser;
          if (mounted) {
            setToken(savedToken);
            setUser(parsed);
            setProfileName(parsed.displayName ?? "");
            setProfileUsername(parsed.username ?? "");
          }
        } else if (savedToken || savedUser) {
          await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
        }
      } catch {
        await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    restore();
    return () => { mounted = false; };
  }, []);

  const refreshChats = async (authToken = token) => {
    if (!authToken) return [];
    const data = await apiRequest("/chats", {}, authToken);
    const list = (data.chats ?? []).map((c: any): ChatItem => ({
      id: String(c.id),
      other_user: { id: String(c.other_user?.id ?? ""), username: c.other_user?.username ?? "", displayName: c.other_user?.displayName ?? c.other_user?.username ?? "Користувач" },
      last_message: c.last_message ? { content: c.last_message.content ?? "", senderId: String(c.last_message.senderId ?? c.last_message.sender_id ?? ""), createdAt: c.last_message.createdAt ?? c.last_message.created_at } : null
    }));
    setChats(list);
    return list;
  };

  useEffect(() => {
    if (!token || !user) { setChats([]); return; }
    refreshChats().catch(e => setError("Не вдалося завантажити чати: " + e.message));
    const timer = setInterval(() => refreshChats().catch(() => {}), 5000);
    return () => clearInterval(timer);
  }, [token, user?.id]);

  useEffect(() => {
    if (!token || !activeChat) { setMessages([]); return; }
    let alive = true;
    const loadMessages = async () => {
      const data = await apiRequest(`/chats/${encodeURIComponent(activeChat.id)}/messages`, {}, token);
      if (alive) setMessages((data.messages ?? []).map((m: any): MessageItem => ({
        id: String(m.id), senderId: String(m.senderId ?? m.sender_id), text: m.content ?? m.text ?? "", createdAt: m.createdAt ?? m.created_at
      })));
    };
    loadMessages().catch(e => setError("Помилка повідомлень: " + e.message));
    const timer = setInterval(() => loadMessages().catch(() => {}), 3000);
    return () => { alive = false; clearInterval(timer); };
  }, [token, activeChat?.id]);

  const registerOrLogin = async () => {
    setError("");
    if (!email.trim() || password.length < 8) { setError("Вкажи email і пароль щонайменше з 8 символів."); return; }
    if (!API_URL) { setError("Не задано EXPO_PUBLIC_API_URL у .env."); return; }
    setBusy(true);
    try {
      let data: any;
      if (mode === "Вхід") {
        data = await apiRequest("/auth/login", { method: "POST", body: JSON.stringify({ email: email.trim().toLowerCase(), password }) });
      } else {
        const cleanUsername = username.trim().toLowerCase().replace(/^@/, "");
        if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) throw new Error("Username: 3–30 символів, лише латинські літери, цифри та _.");
        if (displayName.trim().length < 2) throw new Error("Вкажи ім’я довжиною щонайменше 2 символи.");
        data = await apiRequest("/auth/register", { method: "POST", body: JSON.stringify({ username: cleanUsername, email: email.trim().toLowerCase(), password, displayName: displayName.trim() }) });
        data = { ...data, token: (await apiRequest("/auth/login", { method: "POST", body: JSON.stringify({ email: email.trim().toLowerCase(), password }) })).token };
      }
      const raw = data.user;
      const nextUser: AppUser = { id: String(raw.id), username: raw.username, email: raw.email, displayName: raw.displayName ?? raw.display_name ?? displayName.trim() ?? raw.username };
      await AsyncStorage.multiSet([[TOKEN_KEY, data.token], [USER_KEY, JSON.stringify(nextUser)]]);
      setToken(data.token); setUser(nextUser);
      setProfileName(nextUser.displayName); setProfileUsername(nextUser.username);
      setPassword(""); setError("");
    } catch (e: any) {
      setError(e?.message ?? "Не вдалося виконати дію.");
    } finally { setBusy(false); }
  };

  const findPerson = async () => {
    if (!user || !token) return;
    setError(""); setFoundUid(""); setFoundName("");
    const handle = searchName.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_]{3,30}$/.test(handle)) { setError("Введи @username (від 3 до 30 символів)."); return; }
    setBusy(true);
    try {
      const data = await apiRequest(`/users/search?username=${encodeURIComponent(handle)}`, {}, token);
      const match = (data.users ?? []).find((u: any) => u.username.toLowerCase() === handle);
      if (!match) throw new Error("Користувача з таким @username не знайдено.");
      if (String(match.id) === user.id) throw new Error("Це твій власний профіль.");
      setFoundUid(String(match.id)); setFoundName(match.displayName ?? match.username);
    } catch (e: any) { setError(e?.message ?? "Помилка пошуку."); }
    finally { setBusy(false); }
  };

  const startChat = async (otherUid: string, otherName: string) => {
    if (!token) return;
    setError(""); setBusy(true);
    try {
      const result = await apiRequest("/chats", { method: "POST", body: JSON.stringify({ userId: otherUid }) }, token);
      const list = await refreshChats();
      const chat = list.find(c => c.id === String(result.chatId));
      const selected: ChatItem = chat ?? { id: String(result.chatId), other_user: { id: otherUid, username: searchName.replace(/^@/, ""), displayName: otherName }, last_message: null };
      setActiveChat(selected); setTab("Чати"); setFoundUid(""); setSearchName("");
    } catch (e: any) { setError("Не вдалося відкрити чат: " + (e?.message ?? "")); }
    finally { setBusy(false); }
  };

  const sendMessage = async () => {
    if (!token || !activeChat || !draft.trim()) return;
    const content = draft.trim();
    setDraft(""); setError("");
    try {
      await apiRequest(`/chats/${encodeURIComponent(activeChat.id)}/messages`, { method: "POST", body: JSON.stringify({ content }) }, token);
      const data = await apiRequest(`/chats/${encodeURIComponent(activeChat.id)}/messages`, {}, token);
      setMessages((data.messages ?? []).map((m: any): MessageItem => ({ id: String(m.id), senderId: String(m.senderId ?? m.sender_id), text: m.content ?? m.text ?? "", createdAt: m.createdAt ?? m.created_at })));
      refreshChats().catch(() => {});
    } catch (e: any) { setDraft(content); setError("Не вдалося надіслати: " + (e?.message ?? "")); }
  };

  const saveProfile = async () => {
    setError("Редагування профілю ще не підключене до API. Ім’я поки не змінюється.");
    if (user) setProfileName(user.displayName);
  };

  const signOutNow = async () => {
    await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
    setToken(""); setUser(null); setActiveChat(null); setChats([]); setMessages([]); setTab("Чати");
  };
  const otherName = (chat: ChatItem) => chat.other_user?.displayName || chat.other_user?.username || "Користувач";

  if (loading) return <SafeAreaView style={{ flex:1, backgroundColor:C.bg, justifyContent:"center", alignItems:"center" }}><ActivityIndicator color={C.white} size="large" /></SafeAreaView>;

  return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg} />
    {!API_URL ? <ScrollView contentContainerStyle={{ padding:24, flexGrow:1, justifyContent:"center" }}>
      <View style={{ alignItems:"center", marginBottom:25 }}><View style={{ width:94,height:94,borderRadius:30,backgroundColor:C.green,alignItems:"center",justifyContent:"center" }}><Boat size={70}/></View><Text style={{ color:C.white,fontSize:34,fontWeight:"900",marginTop:16 }}>Blinging</Text></View>
      <View style={{ backgroundColor:C.panel,padding:20,borderRadius:20 }}><Text style={{ color:C.white,fontSize:18,fontWeight:"800" }}>Не задано адресу сервера</Text><Text style={{ color:C.muted,lineHeight:21,marginTop:10 }}>Створи файл .env у корені проєкту та додай адресу API у змінну EXPO_PUBLIC_API_URL. Для локального тесту використовуй адресу Raspberry Pi, доступну з цієї мережі.</Text></View>
    </ScrollView> : !user ? <KeyboardAvoidingView style={{ flex:1 }} behavior={Platform.OS==="ios"?"padding":"height"}><ScrollView contentContainerStyle={{ padding:24,paddingTop:42,flexGrow:1,justifyContent:"center" }}>
      <View style={{ alignItems:"center",marginBottom:26 }}><View style={{ width:86,height:86,borderRadius:28,backgroundColor:C.green,alignItems:"center",justifyContent:"center" }}><Boat size={64}/></View><Text style={{ color:C.white,fontSize:34,fontWeight:"900",marginTop:14 }}>Blinging</Text><Text style={{ color:C.muted,marginTop:7 }}>Тестова версія для твоєї команди</Text></View>
      <View style={{ backgroundColor:C.panel,padding:18,borderRadius:20 }}>
        <View style={{ flexDirection:"row",gap:8 }}>{(["Вхід","Реєстрація"] as const).map(x=><Pressable key={x} onPress={()=>{setMode(x);setError("");}} style={{ flex:1,padding:12,borderRadius:12,backgroundColor:mode===x?C.green:"transparent",alignItems:"center" }}><Text style={{ color:C.white,fontWeight:"800" }}>{x}</Text></Pressable>)}</View>
        {mode==="Реєстрація" && <><Field value={displayName} onChangeText={setDisplayName} placeholder="Твоє ім’я" autoCapitalize="words"/><Field value={username} onChangeText={setUsername} placeholder="@username (унікальний)"/></>}
        <Field value={email} onChangeText={setEmail} placeholder="Email" keyboardType="email-address"/>
        <Field value={password} onChangeText={setPassword} placeholder="Пароль (від 8 символів)" secure/>
        <Action title={busy?"Зачекай…":mode==="Вхід"?"Увійти":"Створити акаунт"} onPress={registerOrLogin} disabled={busy}/>
        <Text style={{ color:C.muted,fontSize:11,lineHeight:17,marginTop:13,textAlign:"center" }}>Використовуй окремий тестовий пароль, не пароль від особистої пошти.</Text>
      </View>
      {!!error && <Text style={{ color:"#FF9C9C",marginTop:14,textAlign:"center" }}>{error}</Text>}
    </ScrollView></KeyboardAvoidingView> : <KeyboardAvoidingView style={{ flex:1 }} behavior={Platform.OS==="ios"?"padding":undefined}>
      <ScrollView ref={messagesScrollRef} style={{ flex:1 }} contentContainerStyle={{ padding:18,paddingBottom:24, flexGrow:1 }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => { if (activeChat) messagesScrollRef.current?.scrollToEnd({ animated:true }); }}>
        {activeChat ? <>
          <Header title={otherName(activeChat)} back={()=>setActiveChat(null)}/>
          <Text style={{ color:C.muted,marginBottom:14,fontSize:12 }}>Приватний чат · Blinging</Text>
          {messages.length===0 && <Text style={{ color:C.muted,textAlign:"center",marginTop:50 }}>Почніть розмову 👋</Text>}
          {messages.map(m=><View key={m.id} style={{ alignSelf:m.senderId===user.id?"flex-end":"flex-start",maxWidth:"86%",backgroundColor:m.senderId===user.id?C.green:C.panel,borderRadius:16,padding:12,marginBottom:8 }}><Text style={{ color:C.white,fontSize:15 }}>{m.text}</Text></View>)}
        </> : <>
          <Header title={tab==="Чати"?"Повідомлення":tab}/>
          {tab==="Чати" && <>
            <Text style={{ color:C.muted,marginBottom:12 }}>Твій акаунт: @{profileUsername}</Text>
            {chats.length===0 && <View style={{ backgroundColor:C.panel,padding:18,borderRadius:17 }}><Text style={{ color:C.white,fontWeight:"700",fontSize:17 }}>Чатів поки немає</Text><Text style={{ color:C.muted,marginTop:7 }}>Перейди в «Пошук», введи @username тестувальника та почни розмову.</Text></View>}
            {chats.map(c=><Pressable key={c.id} onPress={()=>setActiveChat(c)} style={{ backgroundColor:C.panel,padding:15,borderRadius:16,marginBottom:9,flexDirection:"row",alignItems:"center",gap:12 }}><View style={{ width:46,height:46,borderRadius:15,backgroundColor:C.panel2,alignItems:"center",justifyContent:"center" }}><Text style={{ color:C.white,fontWeight:"900",fontSize:18 }}>{otherName(c).slice(0,1).toUpperCase()}</Text></View><View style={{ flex:1 }}><Text style={{ color:C.white,fontWeight:"800",fontSize:16 }}>{otherName(c)}</Text><Text numberOfLines={1} style={{ color:C.muted,marginTop:4 }}>{c.last_message?.content || "Напиши перше повідомлення"}</Text></View><Text style={{ color:C.muted,fontSize:20 }}>›</Text></Pressable>)}
          </>}
          {tab==="Пошук" && <View style={{ backgroundColor:C.panel,padding:17,borderRadius:18 }}><Text style={{ color:C.white,fontWeight:"800",fontSize:18 }}>Знайти тестувальника</Text><Text style={{ color:C.muted,marginTop:6 }}>Пошук за @username.</Text><Field value={searchName} onChangeText={setSearchName} placeholder="@username людини"/><Action title={busy?"Шукаю…":"Знайти"} onPress={findPerson} disabled={busy}/>{!!foundUid && <View style={{ marginTop:16,padding:14,backgroundColor:C.panel2,borderRadius:14 }}><Text style={{ color:C.white,fontWeight:"800" }}>{foundName}</Text><Text style={{ color:C.muted,marginTop:4 }}>@{searchName.replace(/^@/,"")}</Text><Action title="Написати повідомлення" onPress={()=>startChat(foundUid,foundName)} disabled={busy}/></View>}</View>}
          {tab==="Дзвінки" && <View style={{ backgroundColor:C.panel,padding:18,borderRadius:18 }}><Text style={{ color:C.white,fontSize:18,fontWeight:"800" }}>Дзвінки</Text><Text style={{ color:C.muted,lineHeight:21,marginTop:8 }}>Голосові та відеодзвінки ще в розробці. Вони з’являться після підключення WebRTC і серверної сигналізації.</Text></View>}
          {tab==="Стрічка" && <View style={{ backgroundColor:C.panel,padding:18,borderRadius:18 }}><Text style={{ color:C.white,fontSize:18,fontWeight:"800" }}>Стрічка</Text><Text style={{ color:C.muted,lineHeight:21,marginTop:8 }}>Публікації та короткі відео — наступний етап тестування.</Text></View>}
          {tab==="Профіль" && <View style={{ backgroundColor:C.panel,padding:18,borderRadius:18 }}><View style={{ width:66,height:66,borderRadius:22,backgroundColor:C.panel2,alignItems:"center",justifyContent:"center" }}><Text style={{ color:C.white,fontSize:26,fontWeight:"900" }}>{profileName.slice(0,1).toUpperCase()}</Text></View><Text style={{ color:C.white,fontWeight:"900",fontSize:20,marginTop:12 }}>{profileName}</Text><Text style={{ color:C.muted,marginTop:4 }}>@{profileUsername}</Text><Field value={profileName} onChangeText={setProfileName} placeholder="Ім’я для показу" autoCapitalize="words"/><Action title="Зберегти ім’я" onPress={saveProfile} disabled={profileBusy}/><Action title="Вийти з акаунта" onPress={signOutNow} secondary/></View>}
        </>}
      </ScrollView>
      {activeChat ? <View style={{ flexDirection:"row",padding:11,borderTopWidth:1,borderColor:C.line,gap:8 }}><TextInput value={draft} onChangeText={setDraft} placeholder="Повідомлення…" placeholderTextColor={C.muted} multiline style={{ flex:1,maxHeight:110,backgroundColor:C.panel,borderRadius:14,paddingHorizontal:14,paddingVertical:10,color:C.white }}/><Pressable onPress={sendMessage} style={{ backgroundColor:C.green,borderRadius:14,paddingHorizontal:18,justifyContent:"center" }}><Text style={{ color:C.white,fontWeight:"900",fontSize:18 }}>➤</Text></Pressable></View> : <View style={{ flexDirection:"row",paddingHorizontal:5,paddingTop:9,paddingBottom:10,borderTopWidth:1,borderColor:C.line }}>{tabs.map(t=><Pressable key={t} onPress={()=>setTab(t)} style={{ flex:1,alignItems:"center",paddingVertical:7 }}><Text style={{ fontSize:18,color:tab===t?C.white:C.muted }}>{t==="Чати"?"▤":t==="Дзвінки"?"☎":t==="Стрічка"?"◉":t==="Пошук"?"⌕":"●"}</Text><Text style={{ fontSize:10,color:tab===t?C.white:C.muted,marginTop:4,fontWeight:tab===t?"800":"500" }}>{t}</Text></Pressable>)}</View>}
      {!!error && <Pressable onPress={()=>setError("")} style={{ backgroundColor:"#442626",padding:9 }}><Text style={{ color:"#FFD0D0",textAlign:"center",fontSize:12 }}>{error}  ×</Text></Pressable>}
    </KeyboardAvoidingView>}
  </SafeAreaView>;
}
