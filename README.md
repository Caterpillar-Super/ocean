This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## 视频编辑工作台

网站内置 `/editor` 视频剪辑工作台（纯浏览器端处理，素材不上传服务器）：

- 深色剪辑界面：上方预览器占据主要空间，下方时间轴
- 一次上传多个视频（MP4 / WebM / MOV），也可以载入内置示例素材
- 时间轴操作：拖动片段两端裁剪、分割、拖动排序、音量、倍速、撤销/重做
- 导出 WebM（VP9 + Opus，实时渲染，下载到本地）
- 剪辑会话：用中文自然语言完成剪辑，例如「导入示例素材，把第一个视频裁到 2 到 6 秒，然后导出 1080P」
- 首页的「剪辑会话」输入框可以带着一句需求直接进入工作台

示例素材来自 Blender Foundation（Big Buck Bunny / Sintel，CC BY 3.0）以及工作台生成的片头字卡。
导出建议使用 Chrome、Edge 或 Firefox。
