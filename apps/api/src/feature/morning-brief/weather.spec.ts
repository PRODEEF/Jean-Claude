import { createWeatherReader, describeWeather, weatherLabel } from "./weather.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

const LYON = { results: [{ name: "Lyon", latitude: 45.75, longitude: 4.85 }] };
const FORECAST = {
  daily: {
    weather_code: [3],
    temperature_2m_min: [3.6],
    temperature_2m_max: [9.2],
    precipitation_probability_max: [70],
  },
};

describe("weatherLabel", () => {
  it("traduit les codes météo en expressions courtes", () => {
    expect(weatherLabel(0)).toBe("ciel dégagé");
    expect(weatherLabel(63)).toBe("pluie");
    expect(weatherLabel(95)).toBe("orage");
  });

  it("garde une expression neutre pour un code inconnu", () => {
    expect(weatherLabel(42)).toBe("temps variable");
  });
});

describe("describeWeather", () => {
  it("arrondit les températures et annonce un risque de pluie significatif", () => {
    expect(describeWeather("Lyon", { code: 3, min: 3.6, max: 9.2, rainChance: 70 })).toBe(
      "Météo à Lyon : couvert, de 4° à 9°, 70 % de risque de précipitations.",
    );
  });

  it("ne parle pas de pluie quand le risque est faible ou inconnu", () => {
    expect(describeWeather("Lyon", { code: 0, min: 10, max: 20, rainChance: 10 })).not.toContain(
      "risque",
    );
    expect(describeWeather("Lyon", { code: 0, min: 10, max: 20, rainChance: null })).not.toContain(
      "risque",
    );
  });
});

describe("createWeatherReader", () => {
  it("cherche la ville, puis lit la prévision du jour à ses coordonnées", async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(LYON))
      .mockResolvedValueOnce(jsonResponse(FORECAST));

    const line = await createWeatherReader(fetchFn)("Lyon");

    expect(line).toBe("Météo à Lyon : couvert, de 4° à 9°, 70 % de risque de précipitations.");
    expect(String(fetchFn.mock.calls[0][0])).toContain("name=Lyon");
    expect(String(fetchFn.mock.calls[1][0])).toContain("latitude=45.75");
  });

  it("rend null quand la ville est inconnue, sans demander de prévision", async () => {
    const fetchFn = jest.fn().mockResolvedValueOnce(jsonResponse({}));

    await expect(createWeatherReader(fetchFn)("Zzzzz")).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("échoue quand le service répond une erreur : l'appelant décide de s'en passer", async () => {
    const fetchFn = jest.fn().mockResolvedValue(jsonResponse({}, 500));

    await expect(createWeatherReader(fetchFn)("Lyon")).rejects.toThrow("500");
  });
});
