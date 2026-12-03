import { isMyKSuiteAddress } from "./my-ksuite";

describe("isMyKSuiteAddress", () => {
  it("reconnaît les trois domaines gratuits, sans tenir compte de la casse ni des espaces", () => {
    expect(isMyKSuiteAddress("yann@ikmail.com")).toBe(true);
    expect(isMyKSuiteAddress(" Yann@IK.ME ")).toBe(true);
    expect(isMyKSuiteAddress("yann@etik.com")).toBe(true);
  });

  it("ne confond pas avec une boîte Infomaniak sur un domaine personnel", () => {
    expect(isMyKSuiteAddress("yann@autre.ch")).toBe(false);
    expect(isMyKSuiteAddress("yann@monikmail.com")).toBe(false);
  });

  it("refuse ce qui n'est pas une adresse", () => {
    expect(isMyKSuiteAddress("")).toBe(false);
    expect(isMyKSuiteAddress("ikmail.com")).toBe(false);
  });
});
