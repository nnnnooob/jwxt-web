# 强智教务系统前端（自托管）

基于 Next.js 15 + TypeScript + Tailwind CSS v4 构建的**强智科技教务系统（`/jsxsd/`）**轻量前端与自托管代理。

项目**不包含任何学校默认配置**，所有学校域名、显示名称、学期与作息时间均通过环境变量配置，可用于任何使用强智教务系统的高校。

---

## 核心特性

- **清爽主页工作台**
  - 上课实时倒计时 / 学期结课进度条。
  - **今日 / 明日课程双列预览**，桌面端定高切换「本周课表」不跳动。
  - **培养方案 & 绩点**：双层进度条（已修 + 本学期在修）与加权 GPA / 均分。
  - **成绩概览**：各学期 GPA、分数段分布条，支持切换「最新 / 高分」。
  - **本周每天 / 20周走势**波动图，以及**本学期考试科目**卡片（自动按课表剔除未修课程，显示学分、任课教师与结课周状态）。
- **可视化周课表网格**
  - 顶部显示真实月份与日期，高亮当天。
  - 配置作息时间后，左侧显示 1–10 节上下课时间。
  - 课程块仅展示课程名与 `@课室`，点击弹出可拖拽详情抽屉（教师、周次、完整时间段）。
  - 移动端默认打开「整周」并支持**左右滑动切换周次**，可切换「日视图」。
- **执行计划 & 培养方案**
  - 移动端卡片视图 + 桌面端表格视图。
  - 已修课程标注实际分数与绩点，培养目标支持弹窗查看。
- **后台静默同步 & 隐私安全**
  - **绝不存储用户密码**：密码仅用于当次向教务官网验证。
  - 登录成功后维护会话并每 **5 分钟**后台自动静默同步，无需手动刷新。
  - 支持 PWA 安装到手机主屏（含 safe-area 适配）。

---

## 快速开始

### 方式一：Docker Compose（推荐）

```bash
git clone https://github.com/nnnnooob/jwxt-web.git
cd jwxt-web
cp .env.example .env
# 编辑 .env，至少填入 JWXT_ORIGIN（例如 https://jwxt.example.edu.cn）
docker compose up -d --build
```

启动后访问 `http://localhost:3100`（本地 HTTP 调试默认 `COOKIE_SECURE=false`）。

> 部署在 **HTTPS 反向代理**（如 OpenResty / Nginx / Caddy）后，请在 `.env` 中设置：
> ```env
> COOKIE_SECURE=true
> JWT_SECRET=一段足够长的随机字符串
> ```
> 并重新执行 `docker compose up -d --build`。

### 方式二：本地 Node.js 开发

要求 Node.js >= 20：

```bash
npm install
cp .env.example .env.local
# 编辑 .env.local，至少填入 JWXT_ORIGIN
npm run dev
```

---

## 环境变量说明

| 变量名 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `JWXT_ORIGIN` | **是** | 空 | 学校强智教务系统根地址（不含 `/jsxsd`） |
| `NEXT_PUBLIC_SCHOOL_NAME` | 否 | `教务系统` | 页面标题与导航栏显示名称（构建时生效） |
| `NEXT_PUBLIC_SCHOOL_SHORT_NAME` | 否 | `教务` | 简称（构建时生效） |
| `NEXT_PUBLIC_AVAILABLE_TERMS` | 否 | 自动推算最近 4 学期 | 逗号分隔的学期列表 |
| `NEXT_PUBLIC_DEFAULT_TERM` | 否 | 自动取当前学期 | 默认选中学期 |
| `NEXT_PUBLIC_TERM_ANCHORS` | 否 | `{}` | 各学期第 1 周周一日期 JSON，例如 `{"2026-2027-1":"2026-09-07"}` |
| `NEXT_PUBLIC_PERIOD_SCHEDULE` | 否 | `{}` | 1–10 节作息时间 JSON，例如 `{"1":{"start":"08:00","end":"08:45"}}` |
| `COOKIE_SECURE` | 否 | `false` | HTTPS 部署请设为 `true` |
| `JWT_SECRET` | 否 | 自动生成 | 留空会自动生成并持久化至 `DATA_DIR/.jwt_secret` |
| `DATA_DIR` | 否 | `./data`（容器内 `/app/data`） | 本地用户快照缓存目录（已在 `.gitignore` 中排除） |
| `TZ` | 否 | `Asia/Shanghai` | 时区 |

> 如果所在学校的强智系统 HTML 表格列顺序与常见版本略有差异，可在 `src/lib/jwxt/parsers/` 下按需调整对应解析器。

---

## 目录结构

```text
src/
├── config/school.ts         # 读取环境变量的统一配置入口（无内置学校默认值）
├── app/
│   ├── (portal)/            # 登录后的主布局与 4 个核心页面
│   ├── login/               # 登录页
│   └── api/                 # 会话、自动同步、学期切换与单周课表接口
├── components/              # WeekTimetableGrid、BottomSheet、GlassSelect 等组件
└── lib/
    ├── jwxt/                # 强智客户端、会话管理、自动同步与 HTML 解析器
    ├── auth.ts              # 30 天 JWT Cookie（不保存密码）
    ├── storage.ts           # 本地 JSON 快照读写
    ├── week.ts              # 周次计算与节次归一化
    └── insights.ts          # 首页统计与实时课程状态
```

---

## 免责声明与合规提示

- 本项目仅供个人学习、交流与自托管使用，与任何高校及强智科技无任何官方关联。
- 服务**不保存任何用户密码**，所有数据仅缓存在你自己的部署实例 `DATA_DIR` 中。
- 请遵守所在学校的信息系统管理规定，合理使用后台同步频率，切勿进行高频爬取或对外滥用。

## License

[MIT](./LICENSE)
