import React, { useState } from "react";
import { SafeAreaView, View, Text, TextInput, Pressable, ScrollView, StatusBar, KeyboardAvoidingView, Platform } from "react-native";
import Svg, { Path } from "react-native-svg";

const C = { bg: "#071A17", panel: "#102923", panel2: "#15362E", white: "#F4F7F5", muted: "#9CB3AA", line: "#25483E", green: "#0A5B48", accent: "#7568D9" };
type Tab = "Чати" | "Дзвінки" | "Стрічка" | "Пошук" | "Профіль";
type Message = { id: number; text: string; mine: boolean };
type Chat = { id: number; name: string; username: string; preview: string; messages: Message[] };

function Boat({ size = 42 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 64 64">
    <Path d="M31 8 8 39l23-8V8Z" fill="#F4F7F5" />
    <Path d="M35 8v23l21 8L35 8Z" fill="#D9E8E1" />
    <Path d="m8 43 24-8 24 8-24 13L8 43Z" fill="#F4F7F5" />
  </Svg>;
}
function Button({ title, onPress, secondary = false }: { title: string; onPress: () => void; secondary?: boolean }) {
  return <Pressable onPress={onPress} style={{ backgroundColor: secondary ? C.panel2 : C.green, padding: 15, borderRadius: 15, alignItems: "center", marginTop: 12, borderWidth: secondary ? 1 : 0, borderColor: C.line }}>
    <Text style={{ color: C.white, fontWeight: "700", fontSize: 15 }}>{title}</Text>
  </Pressable>;
}
function Header({ title, back }: { title: string; back?: () => void }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 22 }}>
    {back ? <Pressable onPress={back} style={{ padding: 8 }}><Text style={{ color: C.white, fontSize: 24 }}>‹</Text></Pressable> : <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: C.green, alignItems: "center", justifyContent: "center" }}><Boat size={34} /></View>}
    <View><Text style={{ color: C.white, fontWeight: "800", fontSize: 23 }}>{title}</Text><Text style={{ color: C.muted, fontSize: 12 }}>Твій простір для спілкування</Text></View>
  </View>;
}
export default function App() {
  const [signed, setSigned] = useState(false);
  const [tab, setTab] = useState<Tab>("Чати");
  const [mode, setMode] = useState<"Вхід" | "Реєстрація">("Вхід");
  const [query, setQuery] = useState("");
  const [activeChat, setActiveChat] = useState<Chat | null>(null);
  const [draft, setDraft] = useState("");
  const [displayName, setDisplayName] = useState("Користувач Blinging");
  const [username, setUsername] = useState("new_user");
  const [editingProfile, setEditingProfile] = useState(false);
  const [chats, setChats] = useState<Chat[]>([]);
  const [posts, setPosts] = useState<string[]>([]);
  const [postDraft, setPostDraft] = useState("");
  const tabs: Tab[] = ["Чати", "Дзвінки", "Стрічка", "Пошук", "Профіль"];
  const card = (title: string, sub: string, letter: string, onPress?: () => void) => <Pressable key={title} onPress={onPress} style={{ backgroundColor: C.panel, padding: 16, borderRadius: 17, marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 13 }}>
    <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: C.panel2, alignItems: "center", justifyContent: "center" }}><Text style={{ color: C.white, fontWeight: "800", fontSize: 18 }}>{letter}</Text></View>
    <View style={{ flex: 1 }}><Text style={{ color: C.white, fontSize: 16, fontWeight: "700" }}>{title}</Text><Text style={{ color: C.muted, marginTop: 4 }}>{sub}</Text></View>
    <Text style={{ color: C.muted, fontSize: 20 }}>›</Text>
  </Pressable>;
  const sendMessage = () => {
    const value = draft.trim();
    if (!value || !activeChat) return;
    const updated = { ...activeChat, preview: value, messages: [...activeChat.messages, { id: Date.now(), text: value, mine: true }] };
    setChats(old => old.map(c => c.id === updated.id ? updated : c));
    setActiveChat(updated);
    setDraft("");
  };
  const openDemoChat = () => {
    let c = chats.find(x => x.id === 1);
    if (!c) {
      c = { id: 1, name: "Демо-чат", username: "@demo", preview: "Напиши перше повідомлення", messages: [] };
      setChats([c]);
    }
    setActiveChat(c);
  };

  return <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg} />
    {!signed ? <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 55, flexGrow: 1, justifyContent: "center" }}>
      <View style={{ alignItems: "center", marginBottom: 34 }}>
        <View style={{ width: 94, height: 94, borderRadius: 30, backgroundColor: C.green, alignItems: "center", justifyContent: "center", marginBottom: 18 }}><Boat size={70} /></View>
        <Text style={{ fontSize: 34, fontWeight: "900", color: C.white }}>Blinging</Text>
        <Text style={{ color: C.muted, marginTop: 8, fontSize: 15 }}>Повідомлення. Люди. Моменти.</Text>
      </View>
      <View style={{ backgroundColor: C.panel, padding: 20, borderRadius: 22 }}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {(["Вхід", "Реєстрація"] as const).map(x => <Pressable key={x} onPress={() => setMode(x)} style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: mode === x ? C.green : "transparent", alignItems: "center" }}><Text style={{ color: C.white, fontWeight: "700" }}>{x}</Text></Pressable>)}
        </View>
        <Text style={{ color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 16, textAlign: "center" }}>Екран авторизації буде підключений до Google та SMS. Поки можна відкрити локальну демонстрацію інтерфейсу.</Text>
        <Button title="Відкрити деморежим" onPress={() => setSigned(true)} />
      </View>
    </ScrollView> : <>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        {activeChat ? <>
          <Header title={activeChat.name} back={() => setActiveChat(null)} />
          <Text style={{ color: C.muted, marginBottom: 18 }}>{activeChat.username} · Демо-режим</Text>
          {activeChat.messages.length === 0 && <View style={{ padding: 20, backgroundColor: C.panel, borderRadius: 16 }}><Text style={{ color: C.muted, textAlign: "center" }}>Це локальний тест чату. Повідомлення поки не надсилаються іншим людям.</Text></View>}
          {activeChat.messages.map(m => <View key={m.id} style={{ alignSelf: m.mine ? "flex-end" : "flex-start", maxWidth: "85%", backgroundColor: m.mine ? C.green : C.panel, borderRadius: 16, padding: 13, marginBottom: 9 }}><Text style={{ color: C.white, fontSize: 15 }}>{m.text}</Text></View>)}
        </> : <>
          <Header title={tab === "Чати" ? "Повідомлення" : tab} />
          {tab === "Чати" && <>
            <Text style={{ color: C.muted, marginBottom: 14 }}>Твої розмови</Text>
            {chats.map(c => card(c.name, c.preview, c.name.slice(0, 1).toUpperCase(), () => setActiveChat(c)))}
            {chats.length === 0 && <View style={{ backgroundColor: C.panel, padding: 22, borderRadius: 18, alignItems: "center" }}><Text style={{ color: C.white, fontSize: 17, fontWeight: "700" }}>Поки немає чатів</Text><Text style={{ color: C.muted, textAlign: "center", marginTop: 8 }}>Створи тестову розмову, щоб перевірити вигляд повідомлень.</Text><Button title="Відкрити демо-чат" onPress={openDemoChat} /></View>}
          </>}
          {tab === "Дзвінки" && <><View style={{ backgroundColor: C.panel, borderRadius: 18, padding: 18 }}><Text style={{ color: C.white, fontSize: 17, fontWeight: "700" }}>Голосові та відеодзвінки</Text><Text style={{ color: C.muted, marginTop: 8, lineHeight: 20 }}>Інтерфейс дзвінків буде доповнений вхідними викликами, історією та керуванням мікрофоном і камерою. Для реальних дзвінків потрібні сервер сигналізації та WebRTC.</Text></View><Text style={{ color: C.muted, textAlign: "center", marginTop: 24 }}>Історія дзвінків порожня</Text></>}
          {tab === "Стрічка" && <><Text style={{ color: C.white, fontSize: 18, fontWeight: "800", marginBottom: 12 }}>Що нового?</Text><TextInput value={postDraft} onChangeText={setPostDraft} placeholder="Напиши допис..." placeholderTextColor={C.muted} multiline style={{ backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 14, padding: 15, color: C.white, minHeight: 90, textAlignVertical: "top" }} /><Button title="Опублікувати в демо-стрічці" onPress={() => { if (postDraft.trim()) { setPosts([postDraft.trim(), ...posts]); setPostDraft(""); } }} />{posts.map((p, i) => <View key={i} style={{ backgroundColor: C.panel, padding: 16, borderRadius: 16, marginTop: 12 }}><Text style={{ color: C.white }}>{p}</Text><Text style={{ color: C.muted, marginTop: 10, fontSize: 12 }}>Твій демо-допис</Text></View>)}</>}
          {tab === "Пошук" && <><Text style={{ color: C.white, fontSize: 20, fontWeight: "800", marginBottom: 12 }}>Знайти людину</Text><TextInput value={query} onChangeText={setQuery} placeholder="Номер телефону або @username" placeholderTextColor={C.muted} style={{ backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 14, padding: 15, color: C.white }} /><Text style={{ color: C.muted, fontSize: 12, marginTop: 12 }}>Справжній пошук працюватиме через сервер і лише для користувачів, які дозволили знаходити себе.</Text></>}
          {tab === "Профіль" && <>{editingProfile ? <View style={{ backgroundColor: C.panel, padding: 18, borderRadius: 18 }}><Text style={{ color: C.white, fontWeight: "700", fontSize: 17 }}>Редагування профілю</Text><TextInput value={displayName} onChangeText={setDisplayName} placeholder="Ім’я" placeholderTextColor={C.muted} style={{ backgroundColor: C.bg, borderRadius: 12, padding: 13, color: C.white, marginTop: 12 }} /><TextInput value={username} onChangeText={setUsername} placeholder="username" placeholderTextColor={C.muted} autoCapitalize="none" style={{ backgroundColor: C.bg, borderRadius: 12, padding: 13, color: C.white, marginTop: 10 }} /><Button title="Зберегти локально" onPress={() => setEditingProfile(false)} /></View> : <View style={{ alignItems: "center", padding: 26, backgroundColor: C.panel, borderRadius: 20 }}><View style={{ width: 78, height: 78, borderRadius: 26, backgroundColor: C.panel2, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 30, color: C.white }}>{displayName.slice(0, 1).toUpperCase()}</Text></View><Text style={{ color: C.white, fontWeight: "800", fontSize: 20, marginTop: 12 }}>{displayName}</Text><Text style={{ color: C.muted, marginTop: 5 }}>@{username.replace(/^@/, "")}</Text><Button title="Редагувати профіль" secondary onPress={() => setEditingProfile(true)} /></View>}<Button title="Вийти з деморежиму" secondary onPress={() => { setSigned(false); setActiveChat(null); }} /></>}
        </>}
      </ScrollView>
      {activeChat && <View style={{ flexDirection: "row", padding: 12, borderTopWidth: 1, borderColor: C.line, gap: 8 }}><TextInput value={draft} onChangeText={setDraft} placeholder="Повідомлення..." placeholderTextColor={C.muted} style={{ flex: 1, backgroundColor: C.panel, borderRadius: 14, paddingHorizontal: 14, color: C.white }} /><Pressable onPress={sendMessage} style={{ backgroundColor: C.green, borderRadius: 14, paddingHorizontal: 18, justifyContent: "center" }}><Text style={{ color: C.white, fontWeight: "800" }}>➤</Text></Pressable></View>}
      {!activeChat && <View style={{ flexDirection: "row", paddingHorizontal: 8, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg }}>
        {tabs.map(t => <Pressable key={t} onPress={() => setTab(t)} style={{ flex: 1, alignItems: "center", paddingVertical: 8 }}><Text style={{ fontSize: 19, color: tab === t ? C.white : C.muted }}>{t === "Чати" ? "▤" : t === "Дзвінки" ? "☎" : t === "Стрічка" ? "◉" : t === "Пошук" ? "⌕" : "●"}</Text><Text style={{ fontSize: 11, color: tab === t ? C.white : C.muted, marginTop: 4, fontWeight: tab === t ? "800" : "500" }}>{t}</Text></Pressable>)}
      </View>}
      </KeyboardAvoidingView>
    </>}
  </SafeAreaView>;
}
