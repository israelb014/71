import { DEFAULT_NAME } from '../game/logic';
import { health } from '../platform/health';
import { stageArt } from '../ui/art';
import { h } from '../ui/dom';
import { I } from '../ui/icons';

/** First launch on the phone: name the egg, then connect Health Connect. Resolves with the chosen name. */
export function onboarding(root: HTMLElement): Promise<string> {
  return new Promise((done) => {
    const step1 = h(`<div class="onb screen no-nav">
      <div class="stage" style="aspect-ratio:auto;height:230px"><div class="glow"></div><div class="creature small"><img src="${stageArt(0)}" alt="ביצה"></div></div>
      <h1>ביצה חדשה הגיעה</h1>
      <p>בתוכה מחכה יצור זוהר שיגדל מהצעדים, השינה, החלבון והרכיבות שלך. הוא אף פעם לא חולה, לא עצוב ולא נעלם.</p>
      <p style="color:var(--text);font-weight:700;margin-top:8px">איך תקרא לו?</p>
      <input class="field" id="nm" maxlength="24" value="${DEFAULT_NAME}" aria-label="שם היצור">
      <button class="btn teal wide" id="next">המשך</button>
    </div>`);
    root.replaceChildren(step1);
    step1.querySelector('#next')!.addEventListener('click', () => {
      const name = (step1.querySelector('#nm') as HTMLInputElement).value.trim() || DEFAULT_NAME;
      const step2 = h(`<div class="onb screen no-nav">
        <div class="stage" style="aspect-ratio:auto;height:180px"><div class="glow"></div><div class="creature small" style="width:40%"><img src="${stageArt(0)}" alt=""></div></div>
        <h1>חיבור ל-Health Connect</h1>
        <p>צעדים, שינה ורכיבות מ-Garmin, חלבון ואימוני כוח מהאפליקציה 70. רק קריאה, מהיום והלאה.</p>
        <div class="perm-list">
          <div>${I.steps} צעדים</div><div>${I.moon} שינה</div><div>${I.bike} רכיבות ומרחק</div><div>${I.dumbbell} אימוני כוח</div>
          <div>${I.bowl} חלבון</div><div>${I.refresh} עדכון ברקע</div></div>
        <button class="btn teal wide" id="connect">${I.heart} חבר את Health Connect</button>
        <div class="err" id="err"></div>
      </div>`);
      root.replaceChildren(step2);
      const btn = step2.querySelector<HTMLButtonElement>('#connect')!;
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const st = await health().status();
          if (st.available !== 'available') {
            step2.querySelector('#err')!.textContent = st.available === 'update_required' ? 'צריך לעדכן את Health Connect מחנות Play.' : 'Health Connect לא מותקן במכשיר.';
          } else {
            const r = await health().request();
            if (!r.granted.length) step2.querySelector('#err')!.textContent = 'בלי הרשאות היצור לא יקבל אנרגיה. אפשר לחבר אחר כך בהגדרות.';
          }
        } catch { /* continue anyway */ }
        done(name);
      });
    });
  });
}
