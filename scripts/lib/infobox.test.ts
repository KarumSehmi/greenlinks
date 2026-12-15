import { describe, expect, it } from 'vitest';
import { parseFootballInfobox, parseYears, parseTeam } from './infobox.ts';

const SAMPLE = `{{Short description|Egyptian footballer (born 1992)}}
{{Use dmy dates|date=May 2024}}
{{Infobox football biography
| name = Mohamed Salah
| image = Mohamed Salah 2018.jpg
| full_name = Mohamed Salah Hamed Mahrous Ghaly<ref name="Squads">{{cite web |title=Squads}}</ref>
| birth_date = {{birth date and age|df=yes|1992|6|15}}
| birth_place = [[Nagrig]], [[Basyoun]], Egypt
| position = [[Forward (association football)#Winger|Right winger]]
| currentclub = [[Liverpool F.C.|Liverpool]]
| clubnumber = 11
| youthyears1 = 2004–2005 | youthclubs1 = Ittihad Basyoun
| youthyears2 = 2005–2010 | youthclubs2 = [[Al Mokawloon Al Arab SC|Al Mokawloon]]
| years1 = 2010–2012 | clubs1 = [[Al Mokawloon Al Arab SC|Al Mokawloon]] | caps1 = 38 | goals1 = 11
| years2 = 2012–2014 | clubs2 = [[FC Basel|Basel]] | caps2 = 47 | goals2 = 9
| years3 = 2014–2016 | clubs3 = [[Chelsea F.C.|Chelsea]] | caps3 = 13 | goals3 = 2
| years4 = 2015 | clubs4 = → [[ACF Fiorentina|Fiorentina]] (loan) | caps4 = 16 | goals4 = 6
| years5 = 2015–2016 | clubs5 = → [[AS Roma|Roma]] (loan) | caps5 = 34 | goals5 = 14
| years6 = 2016–2017 | clubs6 = [[AS Roma|Roma]] | caps6 = 31 | goals6 = 15
| years7 = 2017– | clubs7 = [[Liverpool F.C.|Liverpool]] | caps7 = 270 | goals7 = 169
| nationalyears1 = 2010–2011 | nationalteam1 = [[Egypt national under-20 football team|Egypt U20]] | nationalcaps1 = 11 | nationalgoals1 = 3
| nationalyears2 = 2011–{{0|0000}} | nationalteam2 = {{nowrap|[[Egypt national football team|Egypt]]}} | nationalcaps2 = 101 | nationalgoals2 = 59
}}
'''Mohamed Salah''' is an Egyptian footballer.`;

describe('infobox parser', () => {
  it('parses a full infobox', () => {
    const p = parseFootballInfobox(SAMPLE)!;
    expect(p.born).toBe('1992-06-15');
    expect(p.position).toBe('Right winger');
    expect(p.currentClub).toBe('Liverpool');
    expect(p.fullName).toBe('Mohamed Salah Hamed Mahrous Ghaly');
    expect(p.clubs).toHaveLength(7);
    expect(p.clubs[0]).toEqual({ team: 'Al Mokawloon Al Arab SC', label: 'Al Mokawloon', from: 2010, to: 2012, apps: 38, goals: 11 });
    expect(p.clubs[3]).toMatchObject({ team: 'ACF Fiorentina', label: 'Fiorentina', from: 2015, to: 2015, loan: true });
    expect(p.clubs[6]).toMatchObject({ team: 'Liverpool F.C.', from: 2017, to: null });
    expect(p.intl[1]).toMatchObject({ team: 'Egypt national football team', label: 'Egypt', from: 2011, to: null });
    expect(p.youth).toHaveLength(2);
  });

  it('parses years', () => {
    expect(parseYears('2013–15')).toEqual({ from: 2013, to: 2015 });
    expect(parseYears('{{0|0000}}2019')).toEqual({ from: 2019, to: 2019 });
    expect(parseYears('2019–')).toEqual({ from: 2019, to: null });
    expect(parseYears('?')).toBeNull();
  });

  it('parses unlinked and templated teams', () => {
    expect(parseTeam('Ittihad Basyoun')).toEqual({ team: 'Ittihad Basyoun', label: 'Ittihad Basyoun', loan: false });
    expect(parseTeam('[[Arsenal F.C.|Arsenal]]{{efn|Some note}}')).toEqual({ team: 'Arsenal F.C.', label: 'Arsenal', loan: false });
    expect(parseTeam('')).toBeNull();
  });
});
