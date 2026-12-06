import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";

describe("Modal", () => {
  it("muestra el contenido y se cierra con Escape", async () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Confirmar acción">
        <p>Contenido del modal</p>
      </Modal>,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Contenido del modal")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("no renderiza nada cuando está cerrado", () => {
    render(
      <Modal open={false} onClose={() => undefined} title="Oculto">
        <p>No visible</p>
      </Modal>,
    );
    expect(screen.queryByText("No visible")).not.toBeInTheDocument();
  });
});
