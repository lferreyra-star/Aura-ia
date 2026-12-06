import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown } from "./Markdown";

describe("Markdown", () => {
  it("renderiza encabezados, énfasis, enlaces y tablas GFM", () => {
    render(
      <Markdown>
        {"## Título\n\n**negrita** y [enlace](https://aura.dev)\n\n| A | B |\n| - | - |\n| 1 | 2 |"}
      </Markdown>,
    );

    expect(screen.getByRole("heading", { name: "Título" })).toBeInTheDocument();
    expect(screen.getByText("negrita")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "https://aura.dev");
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("no ejecuta ni interpreta HTML crudo", () => {
    const { container } = render(<Markdown>{"<script>alert(1)</script>"}</Markdown>);
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain("<script>alert(1)</script>");
  });
});
