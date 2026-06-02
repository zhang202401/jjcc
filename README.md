# 🧮 五年级分数运算 · AI 强化训练

面向小学五年级学生的分数运算 AI 训练网页，部署在 Netlify 上。

## 功能

- **🎯 单项强化**：针对加法、减法、乘法、除法分别练习，可选难度
- **📝 综合测验**：混合题型测试，含详细结果分析和 AI 报告
- **💡 AI 引导**：遇到难题时一键获取解题思路提示
- **📷 拍照上传**：拍照或上传图片，AI 识别手写答案
- **📊 练习记录**：自动保存成绩和错题，追踪进步

## Token 优化策略

- 题目生成和批改完全在本地完成（**零 token 消耗**）
- AI 仅用于引导提示、拍照识别和测验分析
- 引导提示使用精简模式（max_tokens=200）
- 拍照图片压缩至 600px + JPEG 60% 质量
- 相似请求自动缓存（最近 30 条）
- 支持 Claude Haiku / GPT-4o-mini 等低成本模型

## 部署到 Netlify

### 方式一：一键部署

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/your/repo)

### 方式二：手动部署

1. 将项目推送到 Git 仓库
2. 在 Netlify 中连接仓库
3. 构建设置：
   - 构建命令：留空（纯静态）
   - 发布目录：`/`（项目根目录）
4. 环境变量（可选，AI 功能需要）：

| 变量 | 说明 |
|------|------|
| `ANTHROPIC_API_KEY` | Anthropic API Key |
| `OPENAI_API_KEY` | OpenAI API Key |
| `DEFAULT_PROVIDER` | `anthropic` 或 `openai` |

5. 也可以在使用时在网页「设置」中填写 API Key（存储于浏览器本地）

### Netlify Functions

AI 代理函数自动部署到 `/.netlify/functions/ai-proxy`，用于安全转发 API 请求。

## 本地开发

```bash
# 安装 Netlify CLI
npm install -g netlify-cli

# 启动本地开发服务器（含 Functions）
netlify dev

# 或直接用浏览器打开
open index.html
```

## 技术栈

- 纯 HTML/CSS/JavaScript（无框架）
- Netlify Functions（AI API 代理）
- 原生 Web API（Camera、Canvas、LocalStorage）
- 打字稿风格 JS 模块（IIFE 模式）

## 文件结构

```
├── index.html              # 主页面
├── style.css               # 样式
├── js/
│   ├── fraction-engine.js  # 分数生成/运算/批改
│   ├── ai-service.js       # AI 交互层
│   └── app.js              # 应用控制器
├── netlify/
│   └── functions/
│       └── ai-proxy.js     # AI API 代理函数
├── netlify.toml            # Netlify 配置
└── README.md
```
