import { Hono } from "hono";
import { cors } from "hono/cors";
import { parse } from "node-html-parser";

const app = new Hono();

app.use("/*", cors());

app.get("/", (c) => {
  return c.text("Link Metadata API (node-html-parser edition) is running!");
});

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.6998.166 Safari/537.36";

app.get("/metadata", async (c) => {
  const url = c.req.query("url");

  if (!url) {
    return c.json({ error: 'Missing "url" query parameter' }, 400);
  }

  try {
    new URL(url);
  } catch (_e) {
    return c.json({ error: "Invalid URL provided" }, 400);
  }

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
      },
    });

    if (!response.ok) {
      return c.json({ error: "Failed to fetch the URL" }, 502);
    }

    const html = await response.text();

    const root = parse(html);

    const getMetaTag = (name: string) =>
      root.querySelector(`meta[name="${name}"]`)?.getAttribute("content") ||
      root.querySelector(`meta[property="${name}"]`)?.getAttribute("content") ||
      root.querySelector(`meta[itemprop="${name}"]`)?.getAttribute("content");

    const title: string | undefined =
      getMetaTag("og:title") ||
      getMetaTag("twitter:title") ||
      root.querySelector("title")?.text;

    const description: string | undefined =
      getMetaTag("og:description") ||
      getMetaTag("twitter:description") ||
      getMetaTag("description");

    let image: string | null | undefined =
      getMetaTag("og:image") || getMetaTag("twitter:image");

    let icon: string | null | undefined =
      root.querySelector('link[rel="icon"]')?.getAttribute("href") ||
      root.querySelector('link[rel="shortcut icon"]')?.getAttribute("href");

    const makeAbsolute = (
      path: string | undefined | null,
      baseUrl: string
    ): string | null => {
      if (!path) return null;
      try {
        return new URL(path, baseUrl).toString();
      } catch (_e) {
        return null;
      }
    };

    image = makeAbsolute(image, url);
    icon = makeAbsolute(icon, url);

    c.header("Cache-Control", "public, max-age=3600");

    return c.json({
      url,
      title: title || null,
      description: description || null,
      image: image || null,
      icon: icon || null,
    });
  } catch (error) {
    console.error(error);
    return c.json({ error: "Failed to process the URL" }, 500);
  }
});

export default app;
