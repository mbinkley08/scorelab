import { render, screen } from "@testing-library/react";
import { Button } from "@/components/ui/button";

describe("shadcn/ui smoke test", () => {
  it("renders a Button component", () => {
    render(<Button>Get Started</Button>);
    expect(screen.getByRole("button", { name: "Get Started" })).toBeInTheDocument();
  });
});
