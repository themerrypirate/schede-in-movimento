import { describe, expect, test } from "bun:test";

import { addOtherApp, matchExercise, nameKey, type OtherAppOptions, parseCsv, readOtherApp } from "./other-apps";
import type { AppState } from "./types";

const empty = { v: 1, plans: [], sessions: [], measures: [], customExercises: [], clients: [], schedule: {}, photos: [], settings: { allMeasures: false } } as unknown as AppState;
const opts: OtherAppOptions = { unit: "kg", routines: true, untitled: "Allenamento", lang: "en" };

const HEVY = `title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe
"Pull","30 Mar 2026, 13:54","30 Mar 2026, 14:42","Good day","Lat Pulldown (Cable)",,"Slow, please",0,"warmup",27.2,12,,,
"Pull","30 Mar 2026, 13:54","30 Mar 2026, 14:42","Good day","Lat Pulldown (Cable)",,"Slow, please",1,"normal",50,10,,,
"Pull","30 Mar 2026, 13:54","30 Mar 2026, 14:42","Good day","Weird Thing Row",0,"",0,"normal",20,8,,,
"Pull","23 Mar 2026, 13:54","23 Mar 2026, 14:42","","Lat Pulldown (Cable)",,"",0,"normal",45,12,,,
"Cardio","24 Mar 2026, 08:00","24 Mar 2026, 08:30","","Running",,"",0,"normal",,,5.2,1800,`;
const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2020-12-30 18:51:52,"Evening Workout",2h 38m,"Squat (Barbell)",1,100.0,3,0,0,"","",
2020-12-30 18:51:52,"Evening Workout",2h 38m,"Squat (Barbell)",2,110.0,2,0,0,,,
2020-12-28 18:00:00,"Evening Workout",1h,"Plank",1,0,0,0,90,,,`;
const STRONG_NEW = `"Workout #";"Date";"Workout Name";"Duration (sec)";"Exercise Name";"Set Order";"Weight (kg)";"Reps";"RPE";"Distance (meters)";"Seconds";"Notes";"Workout Notes"
1;"2026-09-01 18:00:00";"Push";3720;"Bench Press (Barbell)";"W";40;10;;;;"";""
1;"2026-09-01 18:00:00";"Push";3720;"Bench Press (Barbell)";"Rest Timer";;;;;120;"";""
1;"2026-09-01 18:00:00";"Push";3720;"Bench Press (Barbell)";1;"62,5";8;;;;"";""`;
const FITNOTES = `\uFEFFDate,Exercise,Category,Weight (kg),Weight (lbs),Reps,Distance,Distance Unit,Time,Notes,Kind
2024-11-04,Bench Press (Barbell),Chest,,135,5,,,,"Line one
line ""two""",wr
2024-11-04,Chin Up,Back,,,8,,,,,r
2024-11-04,Running,Cardio,,,,1,mi,15:00,,dt`;

describe("reading the files", () => {
  test("quotes, line breaks and semicolons", () => {
    expect(parseCsv('a;b\r\n"x;1";"say ""hi""\nthere"\r\n')).toEqual([["a", "b"], ["x;1", 'say "hi"\nthere']]);
  });
  test("Hevy", () => {
    const f = readOtherApp(HEVY)!;
    expect([f.app, f.askUnit, f.unread, f.workouts.length]).toEqual(["Hevy", false, 0, 3]);
    const w = f.workouts[0];
    expect(w.start).toBe(new Date(2026, 2, 30, 13, 54).getTime());
    expect(w.end - w.start).toBe(48 * 60_000);
    expect(w.note).toBe("Good day");
    expect(w.entries[0]).toEqual({ name: "Lat Pulldown (Cable)", note: "Slow, please", sets: [{ w: 27.2, r: 12, warm: true, done: true }, { w: 50, r: 10, done: true }] });
    expect(f.workouts[1].entries[0]).toEqual({ name: "Running", note: "5.2 km", sets: [{ w: 0, r: 0, m: 30, done: true }] });
  });
  test("Strong, whose older files do not say the unit", () => {
    const f = readOtherApp(STRONG)!;
    expect([f.app, f.askUnit, f.workouts.length]).toEqual(["Strong", true, 2]);
    expect(f.workouts[0].end - f.workouts[0].start).toBe(158 * 60_000);
    expect(f.workouts[1].entries[0].sets).toEqual([{ w: 0, r: 0, m: 1.5, done: true }]);
  });
  test("Strong's newer files: semicolons, decimal commas, rows that are not sets", () => {
    const f = readOtherApp(STRONG_NEW)!;
    expect([f.app, f.askUnit]).toEqual(["Strong", false]);
    expect(f.workouts[0].end - f.workouts[0].start).toBe(3720_000);
    expect(f.workouts[0].entries[0].sets).toEqual([{ w: 40, r: 10, warm: true, done: true }, { w: 62.5, r: 8, done: true }]);
  });
  test("FitNotes: pounds become kilos, a day is one workout", () => {
    const f = readOtherApp(FITNOTES)!;
    expect([f.app, f.workouts.length]).toEqual(["FitNotes", 1]);
    const [bench, , run] = f.workouts[0].entries;
    expect(bench.sets).toEqual([{ w: 61.23, r: 5, done: true }]);
    expect(bench.note).toBe('Line one\nline "two"');
    expect(run).toMatchObject({ note: "1 mi", sets: [{ m: 15 }] });
    expect(addOtherApp(empty, f, opts).state.sessions[0].title).toBe("Chest · Back · Cardio");
  });
  test("a date that could be read two ways is left out, not guessed", () => {
    const row = (d: string) => `${d},Squat,60,5`;
    const file = (...d: string[]) => readOtherApp(["Date,Exercise,Weight,Reps", ...d.map(row)].join("\n"));
    expect(file("03/04/2026")).toBeNull();
    expect(file("03/04/2026", "23/04/2026")?.workouts.map((w) => new Date(w.start).getMonth())).toEqual([3, 3]);
    expect(file("2026-13-45", "2026-01-02")?.unread).toBe(1);
  });
  test("body measurements from Hevy and Strong", () => {
    const h = readOtherApp("date,weight_kg,fat_percent,neck_cm,left_bicep_cm,right_bicep_cm\n\"2 Jan 2026, 08:00\",80.5,15,38,34,35")!;
    expect(h.measures).toEqual([{ date: new Date(2026, 0, 2, 12).getTime(), weight: 80.5, fat: 15, arm: 35 }]);
    const s = readOtherApp("Date,Measurement Type,Value,Unit,Source\n2026-10-09 07:30:09,Weight,253,lbs,Strong\n2026-10-09 07:31:00,Body Fat Percentage,28.5,%,Strong")!;
    expect(s.measures[0]).toMatchObject({ weight: 114.76, fat: 28.5 });
    const r = addOtherApp(empty, s, opts);
    expect([r.measures, r.state.settings.allMeasures]).toEqual([1, true]);
    expect(addOtherApp(r.state, s, opts).measures).toBe(0);
  });
  test("anything else is refused", () => {
    for (const t of ["", "ciao", "{}", "a,b\n1,2", "Date,Exercise\n", "https://example.com/#d=abc"]) expect(readOtherApp(t)).toBeNull();
  });
});

describe("matching exercises", () => {
  test("word order, plurals and the tool in brackets do not matter", () => {
    expect(nameKey("Bicep Curls (Dumbbell)")).toBe(nameKey("Dumbbell curl"));
    const ids = {
      "Bench Press (Barbell)": "bench", "Squat (Barbell)": "squat", "Bench Press (Dumbbell)": "bench_db", "Incline Bench Press (Dumbbell)": "bench_inc_db",
      "Pull Up": "pullup", "Pushups": "pushup", "Lat Pulldown (Cable)": "lat_pull", "Leg Press (Machine)": "leg_press", "Deadlift (Barbell)": "deadlift",
      "Overhead Press (Barbell)": "ohp", "Shoulder Press (Dumbbell)": "ohp_db", "Hammer Curl (Dumbbell)": "curl_hammer", "Seated Row (Cable)": "row_cable",
      "Bicep Curl (Barbell)": "curl_bb", "Panca piana": "bench", "Squat (Bodyweight)": "bodyweight-squat", "Triceps Pushdown": "pushdown",
      "Romanian Deadlift (Barbell)": "rdl", "Plank": "plank", "Seated Leg Curl (Machine)": "leg_curl_seat",
    };
    expect(Object.fromEntries(Object.keys(ids).map((n) => [n, matchExercise(n)?.id]))).toEqual(ids);
  });
  test("a different tool is a different exercise", () => {
    expect(matchExercise("Bench Press (Smith Machine)")?.id).not.toBe("bench");
    expect(matchExercise("Leg Press (Barbell)")).toBeUndefined();
    expect(matchExercise("Weird Thing Row")).toBeUndefined();
  });
});

describe("adding to the app", () => {
  const f = readOtherApp(HEVY)!;
  test("workouts, unknown exercises and repeated workouts as routines", () => {
    const r = addOtherApp(empty, f, opts);
    expect([r.added, r.already, r.exercises, r.routines]).toEqual([3, 0, ["Weird Thing Row"], ["Pull"]]);
    expect(r.state.customExercises[0]).toMatchObject({ name: "Weird Thing Row", muscle: "back", custom: true });
    expect(r.state.sessions[0].entries[0]).toMatchObject({ exId: "lat_pull", exName: "Lat pulldown" });
    expect(r.state.plans[0].days[0].items[0]).toMatchObject({ exId: "lat_pull", sets: 1, reps: "10", weight: 50 });
  });
  test("the same file twice adds nothing", () => {
    const once = addOtherApp(empty, f, opts).state;
    const twice = addOtherApp(once, f, opts);
    expect([twice.added, twice.already, twice.routines]).toEqual([0, 3, []]);
    expect(twice.state.sessions).toEqual(once.sessions);
    expect(twice.state.customExercises).toEqual(once.customExercises);
  });
  test("a rebuilt routine the person renamed is not made again by a later file", () => {
    const days = (list: number[]) => readOtherApp(["title,start_time,end_time,exercise_title,set_index,weight_kg,reps", ...list.map((d) => `Push,"${d} Mar 2026, 10:00","${d} Mar 2026, 11:00",Bench Press (Barbell),0,60,8`)].join("\n"))!;
    const once = addOtherApp(empty, days([1, 3]), opts).state;
    const renamed = { ...once, plans: once.plans.map((p) => ({ ...p, name: "Spinta" })) };
    const r = addOtherApp(renamed, days([1, 3, 5]), opts);
    expect([r.added, r.routines, r.state.plans.map((p) => p.name)]).toEqual([1, [], ["Spinta"]]);
  });

  test("what is already there stays, and routines can be left out", () => {
    const mine = { id: "s1", title: "Mio", start: Date.now(), end: Date.now(), entries: [] };
    const r = addOtherApp({ ...empty, sessions: [mine] }, f, { ...opts, routines: false });
    expect(r.state.sessions[0]).toEqual(mine);
    expect(r.state.plans).toEqual([]);
  });
  test("pounds are converted only when the file does not say, and automatic names make no routine", () => {
    const r = addOtherApp(empty, readOtherApp(STRONG)!, { ...opts, unit: "lb" });
    expect(r.state.sessions[0].entries[0].sets[0].w).toBe(45.36);
    expect(r.routines).toEqual([]);
    expect(addOtherApp(empty, f, { ...opts, unit: "lb" }).state.sessions[0].entries[0].sets[1].w).toBe(50);
  });
});

describe("warm-ups, effort and more apps", () => {
  const sets = (text: string) => readOtherApp(text)!.workouts.flatMap((w) => w.entries.flatMap((e) => e.sets));
  test("warm-ups are marked and stay out of a rebuilt routine", () => {
    const day = (d: number) => `Push,"${d} Mar 2026, 10:00","${d} Mar 2026, 11:00",Bench Press (Barbell),0,warmup,40,10,\nPush,"${d} Mar 2026, 10:00","${d} Mar 2026, 11:00",Bench Press (Barbell),1,normal,60,8,8.5`;
    const text = `title,start_time,end_time,exercise_title,set_index,set_type,weight_kg,reps,rpe\n${day(1)}\n${day(4)}`;
    expect(sets(text).slice(0, 2)).toEqual([{ w: 40, r: 10, warm: true, done: true }, { w: 60, r: 8, effort: "RPE 8.5", done: true }]);
    expect(addOtherApp(empty, readOtherApp(text)!, opts).state.plans[0].days[0].items[0]).toMatchObject({ sets: 1, reps: "8", weight: 60 });
    expect(sets(STRONG_NEW).map((x) => x.warm ?? false)).toEqual([true, false]);
  });
  test("Lyfta: one column for both scales", () => {
    const f = readOtherApp(`Title,Date,Duration,Description,Notes,Exercise,Exercise Note,Superset id,Weight,Reps,RIR/RPE,Distance,Time,Set Type
Pull,2026-04-17 16:00:05,01:00:00,,,Barbell Curl,slow,,30.000,10,2,,,NORMAL_SET
Pull,2026-04-17 16:00:05,01:00:00,,,Barbell Curl,,,30.000,8,8.5,,,NORMAL_SET
Pull,2026-04-17 16:00:05,01:00:00,,,Barbell Curl,,,30.000,8,,,,NORMAL_SET`)!;
    expect([f.app, f.askUnit, f.workouts[0].end - f.workouts[0].start]).toEqual(["Lyfta", true, 3_600_000]);
    expect(f.workouts[0].entries[0]).toMatchObject({ note: "slow", sets: [{ effort: "RIR 2" }, { effort: "RPE 8.5" }, { r: 8 }] });
    expect(f.workouts[0].entries[0].sets[2].effort).toBeUndefined();
  });
  test("Liftosaur: done repetitions, pounds and universal time", () => {
    const f = readOtherApp(`Workout DateTime,Program,Day Name,Exercise,Is Warmup Set?,Required Reps,Completed Reps,Completed RPE,Required Weight Value,Required Weight Unit,Completed Weight Value,Completed Weight Unit,Notes
2026-03-01T10:00:00.000Z,P,Day 1,Squat,1,5,5,,95,lb,95,lb,
2026-03-01T10:00:00.000Z,P,Day 1,Squat,0,5,4,8,225,lb,225,lb,`)!;
    expect([f.app, f.workouts[0].title, f.workouts[0].start]).toEqual(["Liftosaur", "Day 1", Date.UTC(2026, 2, 1, 10)]);
    expect(f.workouts[0].entries[0].sets).toEqual([{ w: 43.09, r: 5, warm: true, done: true }, { w: 102.06, r: 4, effort: "RPE 8", done: true }]);
  });
  test("Fitbod", () => {
    const f = readOtherApp(`Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier
2024-03-04 18:02:11 +0100,Barbell Bench Press,10,40.0,0.0,0.0,0.0,0.0,true,,1.0
2024-03-04 18:02:11 +0100,Plank,0,0.0,60.0,0.0,0.0,0.0,false,,1.0`)!;
    expect([f.app, f.workouts.length, f.workouts[0].start]).toEqual(["Fitbod", 1, Date.UTC(2024, 2, 4, 17, 2, 11)]);
    expect(f.workouts[0].entries.map((e) => e.sets)).toEqual([[{ w: 40, r: 10, warm: true, done: true }], [{ w: 0, r: 0, m: 1, done: true }]]);
  });
  test("StrongLifts: all the sets on one line", () => {
    const f = readOtherApp(`Date (yyyy/mm/dd),Workout,Workout Name,Exercise,Start Time (h:mm),End Time (h:mm),Notes,Set 1 (Reps),Set 1 (KG),Set 2 (Reps),Set 2 (KG),Set 3 (Reps),Set 3 (KG)
2024/03/05,1,Workout A,Squat,6:30 PM,7:15 PM,felt strong,5,100,5,100,3,100
2024/03/05,1,Workout A,Bench Press,6:30 PM,7:15 PM,,5,60,5,60,0,60
2024/03/07,1,Workout B,Deadlift,7:00 AM,,,5,140,,,,`)!;
    expect([f.app, f.askUnit, f.unread, f.workouts.length]).toEqual(["StrongLifts", false, 0, 2]);
    const a = f.workouts[1];
    expect([a.start, a.end - a.start, a.note]).toEqual([new Date(2024, 2, 5, 18, 30).getTime(), 45 * 60_000, "felt strong"]);
    expect(a.entries.map((e) => e.sets.length)).toEqual([3, 3]);
  });
});
