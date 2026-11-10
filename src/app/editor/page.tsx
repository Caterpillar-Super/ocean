import type { Metadata } from "next";
import Workbench from "@/components/editor/Workbench";

export const metadata: Metadata = {
  title: "视频编辑工作台 | OCEAN CUT",
  description:
    "深色视频剪辑工作台：多视频上传、上方预览器、下方时间轴，支持裁剪、分割、排序、音量与倍速调整、导出 WebM，并可以在会话中用自然语言完成剪辑。",
};

export default function EditorPage() {
  return <Workbench />;
}
