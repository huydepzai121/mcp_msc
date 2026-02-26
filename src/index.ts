#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const BASE_URL =
  "https://muasamcong.mpi.gov.vn/o/egp-portal-notification-system/services";

function stripHtml(html: string): string {
  let text = html.replace(/<[^>]*>/g, "");
  text = text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&aacute;/g, "á")
    .replace(/&agrave;/g, "à")
    .replace(/&atilde;/g, "ã")
    .replace(/&acirc;/g, "â")
    .replace(/&eacute;/g, "é")
    .replace(/&egrave;/g, "è")
    .replace(/&etilde;/g, "ẽ")
    .replace(/&ecirc;/g, "ê")
    .replace(/&iacute;/g, "í")
    .replace(/&igrave;/g, "ì")
    .replace(/&oacute;/g, "ó")
    .replace(/&ograve;/g, "ò")
    .replace(/&otilde;/g, "õ")
    .replace(/&ocirc;/g, "ô")
    .replace(/&uacute;/g, "ú")
    .replace(/&ugrave;/g, "ù")
    .replace(/&ucirc;/g, "û")
    .replace(/&yacute;/g, "ý")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
  return text.replace(/\s+/g, " ").trim();
}

async function apiPost(endpoint: string, body: object): Promise<any> {
  const res = await fetch(`${BASE_URL}/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`API error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

const server = new McpServer({
  name: "msc-mcp",
  version: "1.0.0",
  description:
    "MCP Server cho Hệ thống Mua sắm công - muasamcong.mpi.gov.vn",
});

// Tool 1: get_notification_categories
server.tool(
  "get_notification_categories",
  "Lấy danh sách loại thông báo từ hệ thống Mua sắm công",
  {},
  async () => {
    try {
      const data = await apiPost("get/category/noti-type", {
        category: { categoryTypeCode: "COMMON_NOTI_TYPE" },
      });
      const categories = data?.categories ?? data?.data ?? data ?? [];
      if (!Array.isArray(categories)) {
        return {
          content: [
            { type: "text" as const, text: JSON.stringify(data, null, 2) },
          ],
        };
      }
      const lines = categories.map(
        (c: any, i: number) =>
          `${i + 1}. [${c.categoryCode ?? c.code ?? "?"}] ${c.categoryName ?? c.name ?? "N/A"}`
      );
      return {
        content: [
          {
            type: "text" as const,
            text: `Danh sách loại thông báo:\n${lines.join("\n")}`,
          },
        ],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text" as const, text: `Lỗi: ${err.message}` }],
        isError: true,
      };
    }
  }
);

// Tool 2: get_notifications
server.tool(
  "get_notifications",
  "Lấy danh sách thông báo theo loại từ hệ thống Mua sắm công",
  {
    notiType: z
      .string()
      .describe("Mã loại thông báo, ví dụ: '2' = Thông báo về Hệ thống"),
    pageSize: z
      .number()
      .optional()
      .default(10)
      .describe("Số lượng kết quả mỗi trang"),
    pageNumber: z
      .number()
      .optional()
      .default(0)
      .describe("Số trang (bắt đầu từ 0)"),
    content: z.string().optional().describe("Từ khóa tìm kiếm"),
    isHighlighted: z.string().optional().describe("Lọc thông báo nổi bật"),
  },
  async ({ notiType, pageSize, pageNumber, content, isHighlighted }) => {
    try {
      const commonNoti: any = { notiType };
      if (content) commonNoti.content = content;
      if (isHighlighted) commonNoti.isHighlighted = isHighlighted;

      const data = await apiPost("get-list", {
        pageSize,
        pageNumber,
        commonNoti,
      });
      const items = data?.page?.content ?? data?.data ?? data?.items ?? [];
      const total = data?.page?.totalElements ?? data?.total ?? data?.totalCount ?? 0;
      const totalPages = data?.page?.totalPages ?? Math.ceil(total / pageSize);

      if (!Array.isArray(items) || items.length === 0) {
        return {
          content: [
            { type: "text" as const, text: "Không tìm thấy thông báo nào." },
          ],
        };
      }

      const lines = items.map((item: any, i: number) => {
        const title = item.title ?? item.content ?? "N/A";
        const id = item.commonNotificationId ?? item.id ?? "?";
        const created = item.createdDate ?? item.createDate ?? "?";
        const views = item.viewCount ?? 0;
        const hasFile =
          item.isAttachment === "true" || item.isAttachment === true
            ? "Có"
            : "Không";
        return `${i + 1}. ${title}\n   ID: ${id}\n   Ngày tạo: ${created} | Lượt xem: ${views} | File đính kèm: ${hasFile}`;
      });

      return {
        content: [
          {
            type: "text" as const,
            text: `Thông báo (trang ${pageNumber + 1}/${totalPages || "?"}, tổng: ${total}):\n\n${lines.join("\n\n")}`,
          },
        ],
      };
    } catch (err: any) {
      return {
        content: [{ type: "text" as const, text: `Lỗi: ${err.message}` }],
        isError: true,
      };
    }
  }
);


// Tool 3: get_notification_detail
server.tool(
  "get_notification_detail",
  "Lấy chi tiết một thông báo theo ID từ hệ thống Mua sắm công",
  {
    id: z.string().describe("UUID của thông báo"),
    notiType: z
      .string()
      .optional()
      .default("")
      .describe("Mã loại thông báo (để tìm kiếm)"),
  },
  async ({ id, notiType }) => {
    try {
      const commonNoti: any = {};
      if (notiType) commonNoti.notiType = notiType;

      const data = await apiPost("get-list", {
        pageSize: 100,
        pageNumber: 0,
        commonNoti,
      });
      const items = data?.page?.content ?? data?.data ?? data?.items ?? [];
      const item = Array.isArray(items)
        ? items.find(
            (n: any) =>
              (n.commonNotificationId ?? n.id) === id
          )
        : undefined;

      if (!item) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Không tìm thấy thông báo với ID: ${id}. Hãy thử cung cấp notiType chính xác.`,
            },
          ],
        };
      }

      const title = item.title ?? item.content ?? "N/A";
      const body = item.content
        ? stripHtml(item.content)
        : "Không có nội dung";
      const created = item.createdDate ?? item.createDate ?? "?";
      const startDate = item.startDate ?? "?";
      const views = item.viewCount ?? 0;

      let attachments = "Không có";
      if (item.docFilePath || item.docFileId) {
        const fileName = item.docFilePath ?? "file";
        attachments = `- ${fileName} (ID: ${item.docFileId ?? "?"})`;
      } else {
        const files = item.attachments ?? item.files ?? [];
        if (Array.isArray(files) && files.length > 0) {
          attachments = files
            .map(
              (f: any) =>
                `- ${f.fileName ?? f.name ?? "file"} (ID: ${f.fileId ?? f.id ?? "?"})`
            )
            .join("\n");
        }
      }

      const text = [
        `Tiêu đề: ${title}`,
        `ID: ${id}`,
        `Ngày tạo: ${created}`,
        `Ngày bắt đầu: ${startDate}`,
        `Lượt xem: ${views}`,
        ``,
        `Nội dung:`,
        body,
        ``,
        `File đính kèm:`,
        attachments,
      ].join("\n");

      return { content: [{ type: "text" as const, text }] };
    } catch (err: any) {
      return {
        content: [{ type: "text" as const, text: `Lỗi: ${err.message}` }],
        isError: true,
      };
    }
  }
);

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("MSC MCP Server đang chạy trên stdio");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});