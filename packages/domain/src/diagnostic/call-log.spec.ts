import {
  CALL_LOG_SIZE,
  anonymizePath,
  functionRegion,
  medianMs,
  parseServerTiming,
  pushCall,
  splitDuration,
  type ApiCall,
} from "./call-log";

function call(overrides: Partial<ApiCall> = {}): ApiCall {
  return {
    id: 1,
    method: "GET",
    path: "tasks/lists",
    status: 200,
    totalMs: 900,
    steps: [],
    region: null,
    ...overrides,
  };
}

describe("anonymizePath", () => {
  it("retire le préfixe et remplace les identifiants", () => {
    expect(anonymizePath("/api/tasks/lists/3f2a8c1e-0b7d-4c55-9a3e-1d2f4a6b8c90/tasks")).toBe(
      "tasks/lists/:id/tasks",
    );
  });

  it("laisse intact un chemin sans identifiant", () => {
    expect(anonymizePath("/api/mail/messages")).toBe("mail/messages");
  });
});

describe("parseServerTiming", () => {
  it("lit les étapes et leur durée", () => {
    expect(parseServerTiming("auth;dur=180, total;dur=412")).toEqual([
      { name: "auth", ms: 180 },
      { name: "total", ms: 412 },
    ]);
  });

  it("ne rend rien quand l'en-tête est absent", () => {
    expect(parseServerTiming(null)).toEqual([]);
  });

  it("ignore une étape sans durée lisible", () => {
    expect(parseServerTiming("cache, total;dur=7")).toEqual([{ name: "total", ms: 7 }]);
  });
});

describe("functionRegion", () => {
  it("prend la région de la fonction, la dernière avant l'identifiant", () => {
    expect(functionRegion("cdg1::iad1::abc-123")).toBe("iad1");
  });

  it("prend l'unique région quand il n'y en a qu'une", () => {
    expect(functionRegion("cdg1::abc-123")).toBe("cdg1");
  });

  it("ne devine rien sans en-tête", () => {
    expect(functionRegion(null)).toBeNull();
  });
});

describe("pushCall", () => {
  it("met le plus récent en tête", () => {
    expect(pushCall([call({ id: 1 })], call({ id: 2 })).map((item) => item.id)).toEqual([2, 1]);
  });

  it("n'en garde que le nombre prévu", () => {
    const full = Array.from({ length: CALL_LOG_SIZE }, (_, id) => call({ id }));

    const next = pushCall(full, call({ id: 99 }));

    expect(next).toHaveLength(CALL_LOG_SIZE);
    expect(next[0]?.id).toBe(99);
  });
});

describe("splitDuration", () => {
  it("sépare serveur, identité et reste (réseau)", () => {
    const split = splitDuration(
      call({
        totalMs: 1000,
        steps: [
          { name: "auth", ms: 200 },
          { name: "total", ms: 600 },
        ],
      }),
    );

    expect(split).toEqual({ serverMs: 600, authMs: 200, networkMs: 400 });
  });

  it("ne devine pas quand le serveur n'a rien dit", () => {
    expect(splitDuration(call())).toBeNull();
  });
});

describe("medianMs", () => {
  it("rend la valeur du milieu", () => {
    expect(
      medianMs([call({ totalMs: 100 }), call({ totalMs: 9000 }), call({ totalMs: 300 })]),
    ).toBe(300);
  });

  it("fait la moyenne des deux du milieu quand le nombre est pair", () => {
    expect(medianMs([call({ totalMs: 100 }), call({ totalMs: 300 })])).toBe(200);
  });

  it("ne rend rien pour un journal vide", () => {
    expect(medianMs([])).toBeNull();
  });
});
