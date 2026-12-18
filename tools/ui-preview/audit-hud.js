// QA only. Evaluate in the preview after loading, before an encounter.
// Leave F8 on the new UI. Call window.finishHudAudit() to detach and read results.
// Check summonFrames > 0, enemyOnlyFrames > 0 and both failure counts == 0.
(() => {
	window.finishHudAudit?.();
	const s = window.__scene;
	const main = Array.from(document.querySelectorAll("div"))
		.map((e) => e.shadowRoot?.querySelector("main"))
		.find((m) => m?.querySelector || false);
	if (!main || !s?.ui) throw Error("Load the UI preview first");
	const results = {
		frames: 0,
		summonFrames: 0,
		enemyOnlyFrames: 0,
		legacyFrames: 0,
		missingOrExtraFrames: 0,
		firstFailure: null,
	};
	function visible(o) {
		if (!o) return false;
		for (; o; o = o.parentContainer) if (!o.visible || !o.alpha) return false;
		return true;
	}
	function inspect() {
		const phase = s.phaseManager.getCurrentPhase()?.phaseName;
		if (!s.currentBattle || ![0, 2, 3, 5].includes(s.ui._mode)) return;
		const m = s.ui.getMessageHandler();
		const count = (team) => team.filter((p) => p?.battleInfo?.visible).length;
		const foes = count(s.getEnemyField()),
			allies = count(s.getPlayerField());
		const shown = main.querySelectorAll(".hud").length;
		const legacy = [
			m.bg,
			m.message?.parentContainer,
			m.commandWindow,
			m.movesWindowContainer,
			...[...s.getPlayerParty(), ...s.getEnemyParty()].map(
				(p) => p?.battleInfo,
			),
		].some(visible);
		const summon = phase?.endsWith("SummonPhase");
		const mismatch = summon && s.fieldUI.visible && shown !== foes + allies;
		results.frames++;
		if (summon) results.summonFrames++;
		if (summon && foes && !allies) results.enemyOnlyFrames++;
		if (legacy) results.legacyFrames++;
		if (mismatch) results.missingOrExtraFrames++;
		if (legacy || mismatch)
			results.firstFailure ??= { phase, foes, allies, shown, legacy };
	}
	s.game.events.on("prerender", inspect);
	window.finishHudAudit = () => {
		s.game.events.off("prerender", inspect);
		return results;
	};
})();
