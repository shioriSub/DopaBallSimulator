import { afterEach, describe, expect, it } from 'vitest';
import { Decimal } from './big';
import { cosmic } from './cosmic';
import { newSave } from './save';
import { canTravel, chaosMax, checkDestroyed, planetLock, planetRecord, remnantOwned, travelTo } from './travel';

afterEach(() => {
  cosmic.gravity = 1;
});

/** アポカリプスのあと、地球で遊んでいたセーブ */
function afterApocalypse() {
  const s = newSave();
  s.sing.apocalypse = true;
  s.maxDepth = 640;
  s.prestige.bestDepth = 1234;
  s.data = new Decimal(1e50);
  s.achievements = ['a', 'b'];
  s.prestige.keys = 999;
  s.prestige.count = 5;
  s.sing.count = 3;
  s.sing.tokens = 7;
  s.missionsUnlocked = true;
  s.prestigeUnlocked = true;
  s.addons.unlocked = true;
  s.addons.discovered = ['boost'];
  s.addons.fragments = 500;
  s.stats.clears = 42;
  s.glossary = ['x'];
  return s;
}

describe('REMNANT', () => {
  it('地球は「全周回で最も深く到達した深度」から、100ごとに1つ', () => {
    const s = afterApocalypse();
    expect(planetRecord(s, 'earth')).toBe(1234);
    expect(remnantOwned(s)).toBe(12);
  });

  it('惑星を移っても記録は残り、同じ深度では二度手に入らない', () => {
    const s = afterApocalypse();
    travelTo(s, 'eden');
    expect(planetRecord(s, 'earth')).toBe(1234);
    s.maxDepth = 350;
    expect(remnantOwned(s)).toBe(12 + 3);
    // 地球に戻って浅いところで遊んでも増えない。記録を超えた分だけ増える
    travelTo(s, 'earth');
    s.maxDepth = 900;
    expect(remnantOwned(s)).toBe(15);
    s.maxDepth = 1500;
    expect(remnantOwned(s)).toBe(18);
  });

  it('使った分は減る', () => {
    const s = afterApocalypse();
    s.cosmic.remnantSpent = 10;
    expect(remnantOwned(s)).toBe(2);
  });
});

describe('惑星の移動', () => {
  it('アポカリプスのあとでないとエデンに行けない。マレアなどはエデンを滅ぼすまで行けない', () => {
    const s = newSave();
    expect(planetLock(s, 'eden')).toBe('apocalypse');
    s.sing.apocalypse = true;
    expect(canTravel(s, 'eden')).toBe(true);
    expect(planetLock(s, 'marea')).toBe('eden');
    expect(canTravel(s, 'earth')).toBe(false); // 今いる惑星
  });

  it('リセットされるものと残るもの', () => {
    const s = afterApocalypse();
    travelTo(s, 'eden');
    // リセット
    expect(s.depth).toBe(1);
    expect(s.maxDepth).toBe(1);
    expect(s.data.toNumber()).toBe(0);
    expect(s.prestige.keys).toBe(0);
    expect(s.prestige.count).toBe(0);
    expect(s.sing.count).toBe(0);
    expect(s.sing.tokens).toBe(0);
    expect(s.addons.fragments).toBe(0);
    // 残る
    expect(s.achievements).toEqual(['a', 'b']);
    expect(s.addons.discovered).toEqual(['boost']);
    expect(s.stats.clears).toBe(42);
    expect(s.glossary).toEqual(['x']);
    expect(s.sing.apocalypse).toBe(true);
    // 一度開いたタブは鍵付きに戻さない
    expect(s.missionsUnlocked).toBe(true);
    expect(s.prestigeUnlocked).toBe(true);
    expect(s.addons.unlocked).toBe(true);
  });

  it('エデンに着くと重力は1.2G、CHAOS は最大の半分。地球に戻ると1G', () => {
    const s = afterApocalypse();
    travelTo(s, 'eden');
    expect(s.cosmic.planet).toBe('eden');
    expect(s.cosmic.visited).toEqual(['eden']);
    expect(cosmic.gravity).toBe(1.2);
    expect(s.cosmic.chaos).toBe(30);
    travelTo(s, 'earth');
    expect(cosmic.gravity).toBe(1);
    expect(s.cosmic.chaos).toBe(0);
  });
});

describe('文明の滅亡', () => {
  it('深度1000に届いたら一度だけ滅ぼしたことになり、CHAOS の最大所持量が +20', () => {
    const s = afterApocalypse();
    travelTo(s, 'eden');
    s.maxDepth = 999;
    expect(checkDestroyed(s)).toBe(false);
    s.maxDepth = 1000;
    expect(checkDestroyed(s)).toBe(true);
    expect(checkDestroyed(s)).toBe(false);
    expect(chaosMax(s)).toBe(80);
    expect(planetLock(s, 'marea')).toBe(null);
    // マレアはまだ作っていないので出発できない
    expect(canTravel(s, 'marea')).toBe(false);
  });

  it('地球ではアポカリプスで扱うので、ここでは数えない', () => {
    const s = afterApocalypse();
    s.maxDepth = 1500;
    expect(checkDestroyed(s)).toBe(false);
  });
});

describe('STARSHIP', () => {
  it('段階1は REMNANT 5 で買え、自動化を惑星へ持ち込める', async () => {
    const { buyStarship, canBuyStarship, stageOpen } = await import('./starship');
    const { autoBuyUnlocked, autoPrestigeUnlocked } = await import('./prestige');
    const s = afterApocalypse();
    expect(stageOpen(s, 1)).toBe(true);
    expect(stageOpen(s, 2)).toBe(false);
    expect(buyStarship(s, 'nav')).toBe(true);
    expect(buyStarship(s, 'nav')).toBe(false); // 一度きり
    expect(remnantOwned(s)).toBe(7);
    travelTo(s, 'eden');
    expect(autoPrestigeUnlocked(s)).toBe(true);
    expect(autoBuyUnlocked(s)).toBe(false);
    expect(s.cosmic.starship).toEqual(['nav']);
    // REMNANT が足りないと買えない
    s.cosmic.remnantSpent = 10;
    expect(canBuyStarship(s, 'supply')).toBe(false);
  });
});
