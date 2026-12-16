import { describe, it, test } from "vitest";

// 収集では本体を流さないことを確かめるため、流れたら失敗する。
const fail = (): never => {
  throw new Error("収集でテストの本体が流れた");
};

console.log("収集の途中の出力");

describe("現金販売の会計", () => {
  it("会計を確定すると控えが 1 件残る", { tags: ["@req:bac-checkout:BAC-01"] }, fail);
  it("名前に tag を書く @req:bac-checkout:BAC-02", { retry: 3 }, fail);
  it("遅い試験", { tags: ["slow"] }, fail);
  it.each([100, 500])("お釣りを計算する > %i 円", fail);
  it.skip("飛ばす試験", fail);
  it.todo("これから書く試験");
  describe("入れ子", () => {
    it("入れ子の中の試験", fail);
  });
  describe.skip("飛ばす組", () => {
    it("飛ばす組の中の試験", fail);
  });
});

test("describe の外の試験", fail);
