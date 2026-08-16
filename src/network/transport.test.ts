import { describe, expect, it } from "vitest";
import { publicConnectionError } from "./transport";

describe("connection error presentation", () => {
  it("does not expose peer IDs or raw SDP errors", () => {
    const rawError =
      "could not connect to peer secret-peer-id after exchanging SDP; configure TURN servers";
    const message = publicConnectionError(rawError);

    expect(message).not.toContain("secret-peer-id");
    expect(message).not.toContain("SDP");
    expect(message).toContain("relay");
  });
});
