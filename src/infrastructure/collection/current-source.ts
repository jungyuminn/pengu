import type { CollectionSource } from "../../application/collect-matches";
import { gamesFromList, type LcuMatchList } from "../lcu/match-mapper";
import { listedMayhemPage } from "./listed-history";
import { isLcuMissing } from "../lcu/request";
import { accountRef, lcuSample } from "./lcu-sample";
import { connectCollectionLcu, type RequestBudget } from "./lcu-session";
import { openSgpHistory, trySgpPage, type SgpHistory } from "./sgp-history";

export class CurrentSource implements CollectionSource {
  constructor(
    readonly owner: string,
    private readonly read: (path: string) => Promise<unknown>,
    private readonly puuid?: string,
    private sgp: SgpHistory | null = null,
  ) {}

  static async connect(budget: RequestBudget): Promise<CurrentSource> {
    const session = await connectCollectionLcu(budget);
    const sgp = await openSgpHistory(session.read);
    return new CurrentSource(accountRef(session.puuid), session.read, session.puuid, sgp);
  }

  async history(account: string, page: number) {
    if (account !== this.owner) return null;
    if (this.sgp && this.puuid) {
      const listed = await trySgpPage(this.sgp, this.puuid, page, () => openSgpHistory(this.read));
      this.sgp = listed.sgp;
      if (listed.page) return listed.page;
      if (page !== 0) return { gameIds: [], nextPage: null };
    }
    try {
      const begin = page * 20;
      const list = await this.read(
        `/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=${begin}&endIndex=${begin + 19}`,
      ) as LcuMatchList | null;
      if (!Array.isArray(list?.games) && !Array.isArray(list?.games?.games)) throw new Error("전적 목록 형식을 확인할 수 없습니다.");
      const rows = gamesFromList(list);
      return listedMayhemPage(rows, page < 4 && rows.length === 20 ? page + 1 : null);
    } catch (error) {
      if (isLcuMissing(error)) return null;
      throw error;
    }
  }

  async detail(gameId: number) {
    try {
      return lcuSample(await this.read(`/lol-match-history/v1/games/${gameId}`), this.owner);
    } catch (error) {
      if (isLcuMissing(error)) return null;
      throw error;
    }
  }
}

