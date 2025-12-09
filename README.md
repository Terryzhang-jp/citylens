# CityLens (城市透镜)

AI 驱动的城市街景解读工具。上传一张街景照片，AI 会帮你发现隐藏在城市细节中的故事。

## 功能特性

- 智能街景分析：识别建筑、商铺、城市设施等细节
- 交互式标注：点击图片区域跳转到对应解读
- 多维度解读：现象描述、背后原因、知识延伸
- 深入了解：AI 解释专业术语和概念
- 自定义关注点：选择感兴趣的分析维度
- EXIF 自动识别：从照片提取拍摄时间和地点

## 技术栈

- **框架**: Next.js 15 (App Router)
- **UI**: shadcn/ui + Tailwind CSS
- **AI**: Google Gemini API
- **语言**: TypeScript

## 快速开始

### 1. 安装依赖

```bash
pnpm install
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env`，填入你的 API Key：

```bash
cp .env.example .env
```

```env
GEMINI_API_KEY=your_gemini_api_key
```

### 3. 启动开发服务器

```bash
pnpm dev
```

访问 http://localhost:3000

## 使用方式

1. 上传一张街景照片（支持拖拽或拍照）
2. 填写拍摄地点（带 GPS 的照片可自动识别）
3. 选择感兴趣的分析维度（可选）
4. 点击"开始解读"
5. 查看 AI 生成的分析结果
6. 点击交互区域深入了解每个细节

## 许可证

MIT
