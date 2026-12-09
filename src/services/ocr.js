import TextRecognition, { TextRecognitionScript } from "@react-native-ml-kit/text-recognition";

// 기기 안에서(ML Kit, 네트워크 없음) 원본 사진의 글자를 읽는다. 실패해도 throw하지 않는다.
// 로그에는 이미지 경로·인식 텍스트를 남기지 않는다(에러 코드만).
export async function recognizeImage(uri) {
  const start = performance.now();
  try {
    const result = await TextRecognition.recognize(uri, TextRecognitionScript.KOREAN);
    return { text: result?.text ?? "", ms: Math.round(performance.now() - start) };
  } catch (e) {
    console.warn("글자 인식 실패:", e?.code ?? "unknown");
    return { text: "", ms: Math.round(performance.now() - start), error: true };
  }
}
