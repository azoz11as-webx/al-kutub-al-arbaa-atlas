import { useLocalSearchParams } from "expo-router";
import { Linking, Pressable, Text, View } from "react-native";

/** Narrator pages are part of the full Four Books app; this repository ships the map only. */
export default function NarratorLink() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const url = "https://al-kutub-al-arbaa.pages.dev/narrator/" + encodeURIComponent(String(id ?? ""));
  return (
    <View style={{ flex: 1, backgroundColor: "#060a14", alignItems: "center", justifyContent: "center", padding: 24, gap: 16 }}>
      <Text style={{ color: "#EADDBE", fontSize: 18, textAlign: "center" }}>صفحة الراوي وترجمته الكاملة في تطبيق الكتب الأربعة</Text>
      <Pressable onPress={() => Linking.openURL(url)} style={{ paddingVertical: 10, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1, borderColor: "rgba(242,223,180,.4)" }}>
        <Text style={{ color: "#F3DC9A", fontSize: 16 }}>فتح صفحة الراوي في الموقع ←</Text>
      </Pressable>
      <Pressable onPress={() => Linking.openURL("/atlas")}>
        <Text style={{ color: "#9FE6C8", fontSize: 15 }}>العودة إلى الخريطة</Text>
      </Pressable>
    </View>
  );
}
