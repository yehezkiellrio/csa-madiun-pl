import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const dynamic = "force-static";
export function generateStaticParams() {
  return [{ size: "192" }, { size: "512" }];
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const { size } = await params;
  if (size !== "192" && size !== "512")
    return new Response(null, { status: 404 });
  const width = Number(size);
  const logo = await readFile(join(process.cwd(), "public/csa-logo.png")).catch(
    () => null,
  );
  return new ImageResponse(
    <div
      style={{
        width,
        height: width,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#ffffff",
        color: "#0067ce",
        border: `${Math.round(width * 0.045)}px solid #0067ce`,
        fontWeight: 700,
        fontSize: width * 0.32,
      }}
    >
      {logo ? (
        <img
          alt=""
          src={"data:image/png;base64," + logo.toString("base64")}
          width={Math.round(width * 0.72)}
          style={{ objectFit: "contain" }}
        />
      ) : (
        "CSA"
      )}
    </div>,
    { width, height: width },
  );
}
