import React, { useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Camera,
  useCameraDevice,
  useFrameProcessor,
} from "react-native-vision-camera";
import {
  Face,
  FrameFaceDetectionOptions,
  useFaceDetector,
} from "react-native-vision-camera-face-detector";

/**
 * Jewelry definitions (MVP: Earrings + Necklace)
 * Use transparent PNGs with decent proportions.
 */
type JewelryType = "earrings" | "necklace";

type JewelryItem = {
  id: string;
  type: JewelryType;
  label: string;
  source: any;
};

const JEWELRY: JewelryItem[] = [
  {
    id: "earring1",
    type: "earrings",
    label: "Earrings 1",
    source: require("../../assets/jewelry/earring1.png"),
  },
  {
    id: "earring2",
    type: "earrings",
    label: "Earrings 2",
    source: require("../../assets/jewelry/earring2.png"),
  },
  {
    id: "necklace1",
    type: "necklace",
    label: "Necklace 1",
    source: require("../../assets/jewelry/necklace1.png"),
  },
  {
    id: "necklace2",
    type: "necklace",
    label: "Necklace 2",
    source: require("../../assets/jewelry/necklace2.png"),
  },
];

function clamp(n: number, min: number, max: number) {
  "worklet";
  return Math.max(min, Math.min(max, n));
}

export default function App() {
  const device = useCameraDevice("front");
  const cameraRef = useRef<Camera>(null);

  const [hasPerm, setHasPerm] = useState(false);
  const [selectedId, setSelectedId] = useState(JEWELRY[0].id);

  const selected = useMemo(
    () => JEWELRY.find((j) => j.id === selectedId) ?? JEWELRY[0],
    [selectedId],
  );

  // Face detector options (balanced, real-time)
  const faceDetectionOptions = useMemo<FrameFaceDetectionOptions>(
    () => ({
      performanceMode: "fast",
      landmarkMode: "all",
      contourMode: "none",
      classificationMode: "none",
      trackingEnabled: true,
      minFaceSize: 0.15,
    }),
    [],
  );

  // Face detector plugin
  const { detectFaces } = useFaceDetector(faceDetectionOptions);
  const [faces, setFaces] = useState<Face[]>([]);

  const frameProcessor = useFrameProcessor(
    (frame) => {
      "worklet";
      const detectedFaces = detectFaces(frame);
      runOnJS(setFaces)(detectedFaces);
    },
    [detectFaces],
  );

  useEffect(() => {
    (async () => {
      const cam = await Camera.requestCameraPermission();
      setHasPerm(cam === "granted");
    })();
  }, []);

  // Pick the “main” face: biggest bounding box
  const mainFace = useMemo(() => {
    if (!faces?.length) return null;
    return faces
      .slice()
      .sort(
        (a: Face, b: Face) =>
          b.bounds.width * b.bounds.height - a.bounds.width * a.bounds.height,
      )[0];
  }, [faces]);

  if (!device) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.text}>No camera device found.</Text>
      </SafeAreaView>
    );
  }

  if (!hasPerm) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.text}>Camera permission required.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.previewWrap}>
        <Camera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          device={device}
          isActive={true}
          // Front cam should mirror so overlay feels natural
          // If you prefer non-mirrored math, set mirror={false} and adjust x below.
          // @ts-ignore
          mirror={true}
          frameProcessor={frameProcessor}
          frameProcessorFps={12}
        />

        {/* Jewelry overlay */}
        <TryOnOverlay face={mainFace} selected={selected} />

        {/* Debug: face count */}
        <View style={styles.debugPill}>
          <Text style={styles.debugText}>faces: {faces?.length ?? 0}</Text>
        </View>
      </View>

      {/* Jewelry picker */}
      <View style={styles.picker}>
        <Text style={styles.pickerTitle}>Pick jewelry</Text>
        <View style={styles.pickerRow}>
          {JEWELRY.map((j) => {
            const active = j.id === selectedId;
            return (
              <Pressable
                key={j.id}
                onPress={() => setSelectedId(j.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {j.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.note}>
          MVP: Earrings + Necklace (live face tracking). For rings/hands, we add
          hand landmarks next.
        </Text>
      </View>
    </SafeAreaView>
  );
}

function TryOnOverlay({
  face,
  selected,
}: {
  face: Face | null;
  selected: JewelryItem;
}) {
  if (!face) return null;

  // Face bounds are in the preview coordinate space from VisionCamera.
  // We'll place jewelry relative to face box.
  const { x, y, width, height } = face.bounds;

  // Basic anchors:
  // - Earrings: near left/right edges slightly below upper third
  // - Necklace: centered below chin area (bottom of face box + offset)
  const centerX = x + width / 2;

  // Earrings
  const earY = y + height * 0.48; // around mid-face/jaw region
  const leftEarX = x + width * 0.18;
  const rightEarX = x + width * 0.82;

  // Necklace
  const neckY = y + height * 1.02;
  const neckX = centerX;

  // Scale jewelry based on face size
  const earringSize = clamp(width * 0.18, 30, 120);
  const necklaceW = clamp(width * 1.0, 120, 520);
  const necklaceH = necklaceW * 0.45;

  if (selected.type === "earrings") {
    return (
      <>
        <Image
          source={selected.source}
          style={[
            styles.jewelry,
            {
              width: earringSize,
              height: earringSize * 1.4,
              left: leftEarX - earringSize / 2,
              top: earY - (earringSize * 1.4) / 2,
              opacity: 0.95,
            },
          ]}
          resizeMode="contain"
        />
        <Image
          source={selected.source}
          style={[
            styles.jewelry,
            {
              width: earringSize,
              height: earringSize * 1.4,
              left: rightEarX - earringSize / 2,
              top: earY - (earringSize * 1.4) / 2,
              opacity: 0.95,
            },
          ]}
          resizeMode="contain"
        />
      </>
    );
  }

  // Necklace
  return (
    <Image
      source={selected.source}
      style={[
        styles.jewelry,
        {
          width: necklaceW,
          height: necklaceH,
          left: neckX - necklaceW / 2,
          top: neckY - necklaceH / 2,
          opacity: 0.95,
        },
      ]}
      resizeMode="contain"
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0b0f" },
  previewWrap: { flex: 1, overflow: "hidden" },

  picker: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.08)",
    backgroundColor: "#0b0b0f",
  },
  pickerTitle: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 10,
  },
  pickerRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  chipActive: { backgroundColor: "white" },
  chipText: { color: "white", fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: "#0b0b0f" },

  note: {
    marginTop: 10,
    color: "rgba(255,255,255,0.6)",
    fontSize: 12,
    lineHeight: 16,
  },

  jewelry: {
    position: "absolute",
  },

  debugPill: {
    position: "absolute",
    top: 14,
    left: 14,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  debugText: { color: "white", fontSize: 12, fontWeight: "700" },

  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  text: { color: "white", fontSize: 16 },
});
