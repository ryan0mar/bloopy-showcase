import { describe, it, expect } from "vitest";
import { findMissingKeywords } from "../claude.js";

describe("findMissingKeywords", () => {
  describe("enkeltord", () => {
    it("finner ord med 6-tegns stemming", () => {
      const body = "Hun er veldig tålmodig i hverdagen.";
      expect(findMissingKeywords(body, ["tålmodig"])).toEqual([]);
      expect(findMissingKeywords(body, ["tålmodighet"])).toEqual([]);
    });

    it("merker ord som mangler helt", () => {
      const body = "Han lager god kaffe.";
      expect(findMissingKeywords(body, ["kaffe", "snorker"])).toEqual(["snorker"]);
    });

    it("er case-insensitiv", () => {
      const body = "KAFFE er viktig.";
      expect(findMissingKeywords(body, ["kaffe"])).toEqual([]);
    });

    it("ignorerer tomme stikkord", () => {
      const body = "Noe tekst her.";
      expect(findMissingKeywords(body, ["", "  "])).toEqual([]);
    });
  });

  describe("flerords-fraser", () => {
    it("godtar hele frasen", () => {
      const body = "Hun er alltid tålmodig med gutta på trening.";
      expect(findMissingKeywords(body, ["tålmodig med gutta"])).toEqual([]);
    });

    it("godtar når minst ett hoved-ord finnes (relaxed match)", () => {
      // Ny policy: flerords-fraser godtas så lenge MENINGEN sniker seg inn.
      // Bodyen har "tålmod" (stem for "tålmodig") → ett hoved-ord treffer.
      const body = "Hun har stor tålmodighet hver dag.";
      expect(findMissingKeywords(body, ["tålmodig med gutta"])).toEqual([]);
    });

    it("merker flerords-frase som manglende hvis INGEN hoved-ord treffer", () => {
      const body = "Han liker å lese bøker på kvelden.";
      expect(findMissingKeywords(body, ["tålmodig med gutta"])).toEqual([
        "tålmodig med gutta",
      ]);
    });

    it("godtar når alle hoved-ord finnes", () => {
      const body = "Hun er tålmodig med gutta på trening.";
      expect(findMissingKeywords(body, ["tålmodig med gutta"])).toEqual([]);
    });

    it("håndterer 'morsomme vitser' (to hoved-ord)", () => {
      const body = "Han leverer morsomme vitser på middagen.";
      expect(findMissingKeywords(body, ["morsomme vitser"])).toEqual([]);
    });

    it("håndterer 'god kokk' (begge hoved-ord)", () => {
      const body = "Han er en god kokk på sitt beste.";
      expect(findMissingKeywords(body, ["god kokk"])).toEqual([]);
    });

    it("godtar 'god kokk' når bare 'kokk' finnes (ett hoved-ord holder)", () => {
      const body = "Han er en kokk av rang.";
      expect(findMissingKeywords(body, ["god kokk"])).toEqual([]);
    });

    it("stopp-ord regnes ikke som hoved-ord", () => {
      // Frasen "og jeg" ville matchet stopp-ord — men de er ekskludert fra
      // hoved-ord, så vi krever at hele frasen står ordrett.
      const body = "og jeg tenker på det.";
      // Hele frasen finnes i bodyen, så den godtas.
      expect(findMissingKeywords(body, ["og jeg"])).toEqual([]);
    });
  });

  it("returnerer kun de manglende, ikke alle", () => {
    const body = "Hun lager kaffe og ler høyt.";
    const result = findMissingKeywords(body, ["kaffe", "snorker", "ler høyt"]);
    expect(result).toEqual(["snorker"]);
  });
});
