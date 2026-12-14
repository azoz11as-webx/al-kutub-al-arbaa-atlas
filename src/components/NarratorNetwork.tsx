import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { NarratorNetwork as Network, NetNode } from "../db/api";
import { radius } from "../theme/tokens";
import { useTheme } from "../theme/theme";
import { Txt } from "./ui";

export const STATUS_COLORS: Record<number, string> = {
  0: "#8A8F98",
  1: "#2E7D5B",
  2: "#C0392B",
  3: "#D9962B",
  4: "#7E57C2",
};
export const STATUS_LABELS: Record<number, string> = {
  1: "ثقة",
  2: "ضعيف",
  3: "مذكور دون توثيق أو تضعيف (مجهول الحال)",
  4: "مختلف فيه",
  5: "مشترك (يُطلق هذا الاسم على أكثر من راوٍ)",
  6: "مشترك بين ثقتين",
  0: "لم يُربط بترجمته بعد",
};

const STEP = 8;
const NODE_H = 52;
const GAP = 12;
const CENTER_W = 96;
const CENTER_H = 70;
const LINK = 30;

/** Narrator in the centre, teachers on the right, students on the left. Plain Views, so it works offline on web and native. */
export function NarratorNetworkView({ name, network }: { name: string; network: Network }) {
  const { palette, font } = useTheme();
  const [width, setWidth] = useState(340);
  const [tCount, setTCount] = useState(STEP);
  const [sCount, setSCount] = useState(STEP);

  const teachers = network.teachers.slice(0, tCount);
  const students = network.students.slice(0, sCount);
  const maxN = Math.max(1, ...teachers.map((x) => x.n), ...students.map((x) => x.n));
  const sideW = Math.max(84, Math.floor((width - CENTER_W - 2 * LINK) / 2));
  const rows = Math.max(teachers.length, students.length, 1);
  const height = Math.max(rows * (NODE_H + GAP) - GAP, CENTER_H);
  const cx = width / 2;
  const cy = height / 2;
  const y = (index: number, count: number) => (height - (count * (NODE_H + GAP) - GAP)) / 2 + index * (NODE_H + GAP);

  const line = (x1: number, y1: number, x2: number, y2: number, n: number, color: string, key: string) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    const thick = 1.5 + 6 * Math.sqrt(n / maxN);
    return (
      <View
        key={key}
        pointerEvents="none"
        style={{
          position: "absolute",
          left: (x1 + x2) / 2 - len / 2,
          top: (y1 + y2) / 2 - thick / 2,
          width: len,
          height: thick,
          borderRadius: thick / 2,
          backgroundColor: color,
          opacity: 0.55,
          transform: [{ rotate: `${angle}deg` }],
        }}
      />
    );
  };

  const node = (item: NetNode, left: number, top: number, key: string) => {
    const color = STATUS_COLORS[item.status] ?? STATUS_COLORS[0]!;
    return (
      <Pressable
        key={key}
        onPress={() => router.push(`/narrator/${item.other_id}`)}
        style={[styles.node, { left, top, width: sideW, height: NODE_H, borderColor: color, backgroundColor: `${color}22` }]}
      >
        <Txt size={font(12)} weight="bold" numberOfLines={2} style={{ textAlign: "center", lineHeight: font(16) }}>
          {item.name_ar}
        </Txt>
        <Txt size={font(11)} color={palette.muted}>
          {item.etype === 1
            ? `${item.n} طريقاً · طريق إلى كتاب`
            : `${item.n} حديثاً${item.flag === 3 ? " · يخالفه الخوئي" : item.flag && item.flag >= 4 ? " · للمراجعة" : item.flag ? " · غير متحقق" : ""}`}
        </Txt>
      </Pressable>
    );
  };

  const centerColor = STATUS_COLORS[network.status] ?? STATUS_COLORS[0]!;
  const tRight = width - sideW;
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.heads}>
        <Txt size={font(14)} weight="bold">
          {`شيوخه (${network.teachersTotal})`}
        </Txt>
        <Txt size={font(14)} weight="bold">
          {`تلاميذه (${network.studentsTotal})`}
        </Txt>
      </View>
      <Txt size={font(11)} color={palette.muted}>
        «حديثاً»: روى عنه مباشرة في الأسانيد. «طريق إلى كتاب»: ورد في طريق النجاشي أو الفهرست إلى كتاب صاحبه، وليس رواية مباشرة. «للمراجعة»: صلة نادرة أو بلا نص يسندها أو يشكل زمنها. «غير متحقق»: تخالف الوفاة أو الطبقة.
      </Txt>
      <View style={{ height, width: "100%" }} onLayout={(e) => setWidth(Math.max(260, e.nativeEvent.layout.width))}>
        {teachers.map((item, i) => line(tRight, y(i, teachers.length) + NODE_H / 2, cx + CENTER_W / 2, cy, item.n, STATUS_COLORS[item.status] ?? "#8A8F98", `lt${item.other_id}`))}
        {students.map((item, i) => line(sideW, y(i, students.length) + NODE_H / 2, cx - CENTER_W / 2, cy, item.n, STATUS_COLORS[item.status] ?? "#8A8F98", `ls${item.other_id}`))}
        {teachers.map((item, i) => node(item, tRight, y(i, teachers.length), `t${item.other_id}`))}
        {students.map((item, i) => node(item, 0, y(i, students.length), `s${item.other_id}`))}
        <View
          style={[styles.center, { left: cx - CENTER_W / 2, top: cy - CENTER_H / 2, width: CENTER_W, height: CENTER_H, borderColor: centerColor, backgroundColor: `${centerColor}33` }]}
        >
          <Txt size={font(13)} weight="bold" numberOfLines={3} style={{ textAlign: "center", lineHeight: font(17) }}>
            {name}
          </Txt>
        </View>
      </View>
      <View style={styles.heads}>
        {network.teachersTotal > tCount ? (
          <Pressable onPress={() => setTCount((value) => value + STEP)}>
            <Txt size={font(14)} color={palette.accent}>
              {`المزيد من الشيوخ (${network.teachersTotal - tCount})`}
            </Txt>
          </Pressable>
        ) : (
          <View />
        )}
        {network.studentsTotal > sCount ? (
          <Pressable onPress={() => setSCount((value) => value + STEP)}>
            <Txt size={font(14)} color={palette.accent}>
              {`المزيد من التلاميذ (${network.studentsTotal - sCount})`}
            </Txt>
          </Pressable>
        ) : (
          <View />
        )}
      </View>
      <View style={styles.legend}>
        {[1, 2, 4, 6, 5, 3, 0].map((code) => (
          <View key={code} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: STATUS_COLORS[code] }]} />
            <Txt size={font(12)} color={palette.muted}>
              {STATUS_LABELS[code]}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heads: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
  node: { position: "absolute", borderWidth: 2, borderRadius: radius.lg, paddingHorizontal: 4, paddingVertical: 3, alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", borderWidth: 3, borderRadius: radius.lg, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  legend: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 10 },
  legendItem: { flexDirection: "row-reverse", alignItems: "center", gap: 5 },
  dot: { width: 12, height: 12, borderRadius: radius.sm },
});
