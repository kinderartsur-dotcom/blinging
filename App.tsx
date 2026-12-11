import React, { useState } from "react";
import { SafeAreaView, View, Text, TextInput, Pressable, ScrollView, StatusBar } from "react-native";
import Svg, { Path } from "react-native-svg";

const C = { bg: "#071A17", panel: "#102923", panel2: "#15362E", white: "#F4F7F5", muted: "#9CB3AA", line: "#25483E", green: "#0A5B48" };
type Tab = "Чати" | "Дзвінки" | "Стрічка" | "Пошук" | "Профіль";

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
function Field({ placeholder, secure = false }: { placeholder: string; secure?: boolean }) {
  return <TextInput placeholder={placeholder} placeholderTextColor={C.muted} secureTextEntry={secure} style={{ backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 14, padding: 15, color: C.white, marginTop: 12, fontSize: 15 }} />;
}
function Header({ title }: { title: string }) {
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 22 }}>
    <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: C.green, alignItems: "center", justifyContent: "center" }}><Boat size={34} /></View>
    <View><Text style={{ color: C.white, fontWeight: "800", fontSize: 23 }}>{title}</Text><Text style={{ color: C.muted, fontSize: 12 }}>Твій простір для спілкування</Text></View>
  </View>;
}
export default function App() {
  const [signed, setSigned] = useState(false);
  const [tab, setTab] = useState<Tab>("Чати");
  const [mode, setMode] = useState<"Вхід" | "Реєстрація">("Вхід");
  const [query, setQuery] = useState("");
  const tabs: Tab[] = ["Чати", "Дзвінки", "Стрічка", "Пошук", "Профіль"];
  const card = (title: string, sub: string, letter: string) => <View key={title} style={{ backgroundColor: C.panel, padding: 16, borderRadius: 17, marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 13 }}>
    <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: C.panel2, alignItems: "center", justifyContent: "center" }}><Text style={{ color: C.white, fontWeight: "800", fontSize: 18 }}>{letter}</Text></View>
    <View style={{ flex: 1 }}><Text style={{ color: C.white, fontSize: 16, fontWeight: "700" }}>{title}</Text><Text style={{ color: C.muted, marginTop: 4 }}>{sub}</Text></View>
  </View>;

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
        <Field placeholder="Номер телефону або email" />
        <Field placeholder="Пароль" secure />
        <Button title={mode === "Вхід" ? "Увійти" : "Створити акаунт"} onPress={() => setSigned(true)} />
        <Button title="Продовжити з Google" secondary onPress={() => {}} />
        <Text style={{ color: C.muted, fontSize: 11, lineHeight: 17, marginTop: 16, textAlign: "center" }}>Демонстраційний екран. Реальну авторизацію підключимо окремим етапом.</Text>
      </View>
    </ScrollView> : <>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 30 }}>
        <Header title={tab === "Чати" ? "Повідомлення" : tab} />
        {tab === "Чати" && card("Blinging", "Тут з’являться твої приватні чати", "B")}
        {tab === "Дзвінки" && <><Text style={{ color: C.white, fontSize: 20, fontWeight: "800", marginBottom: 12 }}>Дзвінки</Text><View style={{ backgroundColor: C.panel, borderRadius: 18, padding: 18, marginBottom: 12 }}><Text style={{ color: C.white, fontSize: 17, fontWeight: "700" }}>Голосові та відеодзвінки</Text><Text style={{ color: C.muted, marginTop: 8, lineHeight: 20 }}>Тут буде історія дзвінків, вхідні виклики та кнопки для голосового або відеозв’язку.</Text></View><Text style={{ color: C.muted, textAlign: "center", marginTop: 24 }}>Поки що дзвінків немає</Text><Text style={{ color: C.muted, fontSize: 12, textAlign: "center", marginTop: 8 }}>Підключення дзвінків через інтернет — наступний технічний етап.</Text></>}
        {tab === "Стрічка" && <>{card("Стрічка", "Публікації та короткі відео", "▶")}<Text style={{ color: C.muted }}>Стрічка готується.</Text></>}
        {tab === "Пошук" && <><Text style={{ color: C.white, fontSize: 20, fontWeight: "800", marginBottom: 12 }}>Знайти людину</Text><TextInput value={query} onChangeText={setQuery} placeholder="Введи номер телефону" placeholderTextColor={C.muted} keyboardType="phone-pad" style={{ backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 14, padding: 15, color: C.white }} /><Text style={{ color: C.muted, fontSize: 12, marginTop: 12 }}>Пошук працюватиме лише для користувачів, які його дозволили.</Text></>}
        {tab === "Профіль" && <><View style={{ alignItems: "center", padding: 26, backgroundColor: C.panel, borderRadius: 20 }}><View style={{ width: 78, height: 78, borderRadius: 26, backgroundColor: C.panel2, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 30, color: C.white }}>?</Text></View><Text style={{ color: C.white, fontWeight: "800", fontSize: 20, marginTop: 12 }}>Твій профіль</Text><Text style={{ color: C.muted, marginTop: 5 }}>@username</Text></View><Button title="Налаштування профілю" secondary onPress={() => {}} /><Button title="Вийти" secondary onPress={() => setSigned(false)} /></>}
      </ScrollView>
      <View style={{ flexDirection: "row", paddingHorizontal: 8, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg }}>
        {tabs.map(t => <Pressable key={t} onPress={() => setTab(t)} style={{ flex: 1, alignItems: "center", paddingVertical: 8 }}><Text style={{ fontSize: 19, color: tab === t ? C.white : C.muted }}>{t === "Чати" ? "▤" : t === "Дзвінки" ? "☎" : t === "Стрічка" ? "◉" : t === "Пошук" ? "⌕" : "●"}</Text><Text style={{ fontSize: 11, color: tab === t ? C.white : C.muted, marginTop: 4, fontWeight: tab === t ? "800" : "500" }}>{t}</Text></Pressable>)}
      </View>
    </>}
  </SafeAreaView>;
}