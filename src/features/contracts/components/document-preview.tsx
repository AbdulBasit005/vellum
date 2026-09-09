import { parseDocumentBlocks } from "@/features/documents/blocks";

export type DocumentPreviewBrand = {
  organizationName: string;
  brandColor?: string | null;
  logoDataUrl?: string | null;
  textureDataUrl?: string | null;
  contactLines: string[];
  clientName: string;
  clientCompany: string | null;
};

export function DocumentPreview({
  title,
  body,
  brand,
}: {
  title: string;
  body: string;
  brand: DocumentPreviewBrand;
}) {
  const blocks = parseDocumentBlocks(body);
  const accent = brand.brandColor && /^#[0-9A-Fa-f]{6}$/.test(brand.brandColor) ? brand.brandColor : undefined;

  return (
    <article
      className="relative max-h-[40rem] overflow-auto border border-line bg-paper-raised p-5"
      style={accent ? { borderTopColor: accent, borderTopWidth: 3 } : undefined}
    >
      {brand.textureDataUrl ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.12]"
          style={{ backgroundImage: `url(${brand.textureDataUrl})` }}
        />
      ) : null}
      <div className="relative">
      <header className="mb-4 grid gap-2 border-b border-line pb-3">
        <div className="flex items-start gap-3">
          {brand.logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logoDataUrl} alt="" className="h-9 w-auto max-w-28 object-contain" />
          ) : null}
          <div className="min-w-0">
            <p className="font-medium" style={accent ? { color: accent } : undefined}>
              {brand.organizationName}
            </p>
            {brand.contactLines.length > 0 ? (
              <p className="text-sm text-ink-muted">{brand.contactLines.join(" · ")}</p>
            ) : null}
          </div>
        </div>
        <h3 className="font-serif text-xl">{title || "Untitled contract"}</h3>
        <div className="grid gap-1 text-sm sm:grid-cols-2">
          <p>
            <span className="text-ink-muted">Provider. </span>
            {brand.organizationName}
          </p>
          <p>
            <span className="text-ink-muted">Client. </span>
            {[brand.clientName, brand.clientCompany].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>
      <div className="grid gap-3 text-sm">
        {blocks.map((block, index) => {
          if (block.type === "heading") {
            const number = blocks.slice(0, index + 1).filter((item) => item.type === "heading").length;
            return (
              <h4 key={index} className="font-serif text-base" style={accent ? { color: accent } : undefined}>
                {number}. {block.text}
              </h4>
            );
          }
          if (block.type === "paragraph") {
            return (
              <p key={index} className="whitespace-pre-wrap text-ink">
                {block.text}
              </p>
            );
          }
          if (block.type === "table") {
            return (
              <div key={index} className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-paper-sunken">
                      {block.headers.map((header, headerIndex) => (
                        <th key={headerIndex} className="border border-line px-2 py-1.5 font-medium">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} className="border border-line px-2 py-1.5">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          if (index > 0 && blocks[index - 1]?.type === "signature") return null;
          const group = blocks.slice(index).filter((item, offset, all) => {
            if (item.type !== "signature") return false;
            return offset === 0 || all[offset - 1]?.type === "signature";
          });
          return (
            <div key={index} className="grid gap-3 sm:grid-cols-2">
              {group.map((item, itemIndex) =>
                item.type === "signature" ? (
                  <p
                    key={itemIndex}
                    className="flex min-h-24 flex-col justify-end border border-dashed border-line px-3 py-3 text-ink-muted"
                  >
                    <span className="text-sm font-medium text-ink">{item.label}</span>
                    <span className="mt-6 border-t border-line pt-1">Sign here</span>
                  </p>
                ) : null,
              )}
            </div>
          );
        })}
      </div>
      </div>
    </article>
  );
}
