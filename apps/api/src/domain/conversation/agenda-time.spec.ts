import { describeDelay } from "./agenda-time.js";

describe("describeDelay", () => {
  it("dit « maintenant » à la minute près", () => {
    expect(describeDelay(0)).toBe("maintenant");
  });

  it("compte en minutes sous l'heure, en heures et minutes au-delà", () => {
    expect(describeDelay(48)).toBe("dans 48 min");
    expect(describeDelay(60)).toBe("dans 1 h");
    expect(describeDelay(90)).toBe("dans 1 h 30");
    expect(describeDelay(125)).toBe("dans 2 h 05");
  });

  it("dit depuis combien de temps c'est passé", () => {
    expect(describeDelay(-20)).toBe("passé depuis 20 min");
    expect(describeDelay(-135)).toBe("passé depuis 2 h 15");
  });
});
