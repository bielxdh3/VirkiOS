// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import store from './app/store';
import { startTimer } from './app/storeUtils';

const initialState = JSON.parse(JSON.stringify(store.state));

function runCurrentTimer() {
  const state = store.state;
  const mode = state.progress[state.progress.length - 1];
  startTimer(state);
  vi.advanceTimersByTime(state[mode] * 60000 + 200);
}

describe('Pomodoro timer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    document.body.innerHTML = '<audio id="alarmPlayer"></audio>';
    store.replaceState(JSON.parse(JSON.stringify(initialState)));
    store.commit('setInitialTimer');
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('runs work, short break, work, long break and then starts over', () => {
    store.commit('updateTimeSetting', { propName: 'workInterval', propValue: 1 });
    store.commit('updateTimeSetting', { propName: 'shortBreak', propValue: 2 });
    store.commit('updateTimeSetting', { propName: 'longBreak', propValue: 3 });
    store.commit('updateTimeSetting', { propName: 'shortBreakCount', propValue: 1 });
    expect(store.state.counter).toBe('01:00');

    runCurrentTimer();
    expect(store.state.progress).toEqual(['workInterval', 'shortBreak']);
    expect(store.state.finishedMessage).toBe('The work interval timer has finished. Next up is a short break.');
    expect(store.state.isShowFinishedPopup).toBe(true);
    expect(store.state.isTimerInProgress).toBe(false);
    store.commit('prepareNextTimerMode');
    expect(store.state.counter).toBe('02:00');
    expect(store.state.isShowFinishedPopup).toBe(false);
    expect(document.title).toBe('Pomodoro Timer - IT Tools');

    runCurrentTimer();
    expect(store.state.progress).toEqual(['workInterval', 'shortBreak', 'workInterval']);
    store.commit('prepareNextTimerMode');
    expect(store.state.counter).toBe('01:00');

    runCurrentTimer();
    expect(store.state.progress).toEqual(['workInterval', 'shortBreak', 'workInterval', 'longBreak']);
    expect(store.state.finishedMessage).toBe('The work interval timer has finished. Next up is a long break.');
    store.commit('prepareNextTimerMode');
    expect(store.state.progress).toEqual(['workInterval', 'shortBreak', 'workInterval', 'longBreak']);
    expect(store.state.counter).toBe('03:00');

    runCurrentTimer();
    expect(store.state.progress).toEqual([
      'workInterval',
      'shortBreak',
      'workInterval',
      'longBreak',
      'workInterval',
    ]);
    expect(store.state.finishedMessage).toBe('The long break timer has finished. Next up is a work interval.');
    store.commit('prepareNextTimerMode');
    expect(store.state.progress).toEqual(['workInterval']);
    expect(store.state.counter).toBe('01:00');
    expect(store.state.isTimerInProgress).toBe(false);
  });

  it('marks the timer out of progress after resetting the current timer', () => {
    startTimer(store.state);
    vi.advanceTimersByTime(1000);
    expect(store.state.isTimerRunning).toBe(true);
    expect(store.state.isTimerInProgress).toBe(true);

    store.commit('timerResetCurrent');
    expect(store.state.isTimerRunning).toBe(false);
    expect(store.state.isTimerInProgress).toBe(false);
    expect(store.state.counter).toBe('25:00');

    store.commit('updateTimeSetting', { propName: 'workInterval', propValue: 10 });
    expect(store.state.counter).toBe('10:00');
  });
});