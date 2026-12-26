import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const types = {
  ".js": "text/javascript",
  ".gz": "application/octet-stream",
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".txt": "text/plain",
};
const port = Number(process.env.PORT || 8747);
http
  .createServer((req, res) => {
    let name = req.url.split("?")[0].slice(1) || "index.html";
    if (!/^[\w-][\w.-]+$/.test(name) || !fs.existsSync("docs/" + name)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": types[path.extname(name)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    fs.createReadStream("docs/" + name).pipe(res);
  })
  .listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
