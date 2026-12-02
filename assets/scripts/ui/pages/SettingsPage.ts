import { _decorator, Component, Node, Label, Button, Graphics, Color, HorizontalTextAlignment, UITransform } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC } from '../../config/UISpec';
import { addSpriteAt, addSpriteCenterContain, addLabel, addPanel, makeNode, place, hexColor } from '../UIUtil';
import { addRoundBtnBlock } from '../UIBlocks';
import { pages } from '../PageManager';
import { state, Settings } from '../../core/GameState';
import { platform } from '../../platform/PlatformBridge';
import { audio } from '../../core/AudioManager';
import { showToast } from '../Toast';

const S = SPEC.settings;
const ROW_W = S.rowBgm.w;
const ROW_H = S.rowBgm.h;
const CHIP = 46;
const PAD_L = 13;

interface SpecRow { x: number; y: number; w: number; h: number; text?: string; font?: number; chip?: string }
interface SpecSwitch { x: number; y: number; w: number; h: number }
interface RowDef {
  id: string;
  icon: string;
  text: string;
  type: 'switch' | 'link';
  key?: keyof Settings;
  tag?: string;
  row: SpecRow;
  switchBlock?: SpecSwitch;
}

const ROWS: RowDef[] = [
  { id: 'row-bgm', icon: RES.ui.musicWhite, text: '背景音乐', type: 'switch', key: 'bgm', row: S.rowBgm, switchBlock: S.switchBgm },
  { id: 'row-sfx', icon: RES.ui.soundWhite, text: '音效', type: 'switch', key: 'sfx', row: S.rowSfx, switchBlock: S.switchSfx },
  { id: 'row-vibrate', icon: RES.ui.vibrateWhite, text: '震动反馈', type: 'switch', key: 'vibrate', row: S.rowVibrate, switchBlock: S.switchVibrate },
  { id: 'row-doc', icon: RES.ui.docWhite, text: '用户协议 / 隐私政策', type: 'link', tag: '查看', row: S.rowDoc },
  { id: 'row-service', icon: RES.ui.serviceWhite, text: '联系客服', type: 'link', tag: '进入', row: S.rowService },
  { id: 'row-cache', icon: RES.ui.trashWhite, text: '清除缓存', type: 'link', tag: '清除', row: S.rowCache },
];

/** 设置页：音乐/音效/震动开关 + 协议/客服/清缓存/版本号，行高 73 */
@ccclass('SettingsPage')
export class SettingsPage extends Component {
  onShow(): void {
    this.build();
  }

  private build(): void {
    const root = this.node;
    root.removeAllChildren();

    addSpriteAt(root, 'Bg', RES.ui.bgSettings, 0, 0, S.bg.w, S.bg.h);

    addRoundBtnBlock(root, 'BtnBack', S.btnBack, {
      icon: RES.ui.back,
      onClick: () => { audio.playSfx(RES.audio.click); pages.show('home'); },
    });

    this.buildSign(root);

    const list = addPanel(root, 'List', S.listCard, COLORS.white, 22, {
      shadow: COLORS.line, shadowOffset: 4,
    });
    const listH = S.listCard.h;
    const topLocal = listH / 2 - (ROW_H / 2 + S.rowBgm.y - S.listCard.y);

    ROWS.forEach((row, i) => this.buildRow(list, row, topLocal - i * ROW_H, i < ROWS.length - 1));
    this.buildVersionRow(list, topLocal - ROWS.length * ROW_H);
  }

  /** 顶部悬挂木牌：木板 + 绳结 + 米色立体字 */
  private buildSign(root: Node): void {
    const sign = makeNode(root, 'Sign', S.sign.w, S.sign.h);
    place(sign, S.sign);
    const boardW = S.sign.w - 16;
    const boardH = 64;
    const boardY = 8;

    const shadow = makeNode(sign, 'Shadow', boardW, boardH);
    shadow.setPosition(0, boardY - 5);
    const sg = shadow.addComponent(Graphics);
    sg.fillColor = COLORS.wood2;
    sg.roundRect(-boardW / 2, -boardH / 2, boardW, boardH, 16);
    sg.fill();

    const board = makeNode(sign, 'Board', boardW, boardH);
    board.setPosition(0, boardY);
    // 单 Graphics 顺序绘制：木板底色 → 描边 → 上缘高光（禁止二次 addComponent(Graphics)）
    const bg = board.addComponent(Graphics);
    bg.fillColor = COLORS.wood;
    bg.roundRect(-boardW / 2, -boardH / 2, boardW, boardH, 16);
    bg.fill();
    bg.lineWidth = 3;
    bg.strokeColor = COLORS.wood2;
    bg.roundRect(-boardW / 2, -boardH / 2, boardW, boardH, 16);
    bg.stroke();
    bg.fillColor = new Color(255, 220, 170, 60);
    bg.roundRect(-boardW / 2 + 4, -boardH / 2 + 3, boardW - 8, boardH * 0.35, 12);
    bg.fill();

    // 两根悬挂绳
    const rope = makeNode(sign, 'Ropes', boardW, S.sign.h);
    const rg = rope.addComponent(Graphics);
    rg.strokeColor = new Color(217, 179, 130, 255);
    rg.lineWidth = 5;
    for (const rx of [-boardW / 2 + 26, boardW / 2 - 26]) {
      rg.moveTo(rx, boardY + boardH / 2 - 4);
      rg.lineTo(rx, S.sign.h / 2 - 4);
      rg.stroke();
    }

    addLabel(sign, 'Text', S.sign.text ?? '设置', {
      fontSize: S.sign.font ?? 44, color: COLORS.cream, width: S.sign.w - 30, height: boardH,
      outline: COLORS.wood2,
    }).node.setPosition(0, boardY);
  }

  private buildRow(list: Node, row: RowDef, y: number, divider: boolean): void {
    const rowNode = makeNode(list, 'Row_' + row.id, ROW_W, ROW_H);
    rowNode.setPosition(0, y);

    // 彩色圆角图标底 chip
    const chipColor = row.row.chip ? hexColor(row.row.chip) : COLORS.blue;
    const chip = makeNode(rowNode, 'Chip', CHIP, CHIP);
    chip.setPosition(-ROW_W / 2 + PAD_L + CHIP / 2, 0);
    const cg = chip.addComponent(Graphics);
    cg.fillColor = chipColor;
    cg.roundRect(-CHIP / 2, -CHIP / 2, CHIP, CHIP, 14);
    cg.fill();
    addSpriteCenterContain(chip, 'Icon', row.icon, 30, 30);

    // 文案紧随 chip 左对齐
    const labelLeft = -ROW_W / 2 + PAD_L + CHIP + 14;
    const controlW = row.type === 'switch' ? (row.switchBlock?.w ?? 70) : 86;
    const labelW = ROW_W - (PAD_L + CHIP + 14) - controlW - 18;
    const lab = addLabel(rowNode, 'Label', row.text, {
      fontSize: row.row.font ?? 17, color: COLORS.ink, width: labelW, height: ROW_H,
      align: HorizontalTextAlignment.LEFT,
    });
    this.pinLabel(lab, labelW, ROW_H);
    lab.node.setPosition(labelLeft + labelW / 2, 0);

    if (divider) this.drawDivider(rowNode);

    if (row.type === 'switch' && row.key) {
      this.buildSwitch(rowNode, row.key, row.switchBlock);
    } else {
      this.buildLink(rowNode, row.id, row.tag ?? '查看');
    }
  }

  /** 固定 Label 节点宽高，避免 Label 按文字实测宽度回缩导致左对齐失效 */
  private pinLabel(lab: Label, w: number, h: number): void {
    lab.overflow = Label.Overflow.CLAMP;
    lab.node.getComponent(UITransform).setContentSize(w, h);
  }

  private drawDivider(rowNode: Node): void {
    const line = makeNode(rowNode, 'Divider', ROW_W - 26, 1);
    line.setPosition(0, -ROW_H / 2);
    const g = line.addComponent(Graphics);
    g.strokeColor = COLORS.cream2;
    g.lineWidth = 1;
    const seg = 6;
    for (let x = -(ROW_W - 26) / 2; x < (ROW_W - 26) / 2; x += seg * 2) {
      g.moveTo(x, 0);
      g.lineTo(Math.min(x + seg, (ROW_W - 26) / 2), 0);
      g.stroke();
    }
  }

  private buildLink(row: Node, id: string, tag: string): void {
    const pillW = 86;
    const pillH = 34;
    const pill = makeNode(row, 'LinkPill', pillW, pillH);
    const anchor = S.switchBgm;
    pill.setPosition((anchor.x + anchor.w / 2) - (S.rowBgm.x + ROW_W / 2), 0);
    const p = pill.addComponent(Graphics);
    p.fillColor = COLORS.blue;
    p.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
    p.fill();
    addLabel(pill, 'Link', tag, {
      fontSize: 16, color: COLORS.white, width: pillW, height: pillH,
    });

    const btn = row.addComponent(Button);
    btn.transition = Button.Transition.SCALE;
    row.on(Button.EventType.CLICK, () => {
      audio.playSfx(RES.audio.click);
      if (id === 'row-cache') {
        platform.clearCache(() => showToast(this.node.parent ?? this.node, '缓存已清除'));
      } else if (id === 'row-service') {
        platform.service(() => showToast(this.node.parent ?? this.node, '客服通道一期开放中'));
      } else {
        showToast(this.node.parent ?? this.node, '协议内容一期开放中');
      }
    }, row);
  }

  private buildSwitch(row: Node, key: keyof Settings, block?: SpecSwitch): void {
    const sw = block ?? S.switchBgm;
    const node = makeNode(row, 'Switch', sw.w, sw.h);
    // 行节点已按本行块居中，开关只需在行内做横向偏移，纵向归 0
    const x = (sw.x + sw.w / 2) - (S.rowBgm.x + S.rowBgm.w / 2);
    node.setPosition(x, 0);
    const track = node.addComponent(Graphics);
    this.paintSwitch(track, node, state.settings[key]);

    const btn = node.addComponent(Button);
    btn.transition = Button.Transition.SCALE;
    node.on(Button.EventType.CLICK, () => {
      const next = !state.settings[key];
      state.setSetting(key, next);
      audio.playSfx(RES.audio.click);
      this.paintSwitch(track, node, next);
      if (key === 'bgm') audio.setBgmEnabled(next);
      if (key === 'sfx') audio.setSfxEnabled(next);
    }, node);
  }

  private paintSwitch(track: Graphics, node: Node, on: boolean): void {
    const w = S.switchBgm.w;
    const h = S.switchBgm.h;
    track.clear();
    track.fillColor = on ? hexColor('#7CD245') : new Color(0xdd, 0xdd, 0xdd, 255);
    track.roundRect(-w / 2, -h / 2, w, h, h / 2);
    track.fill();

    let knob = node.getChildByName('Knob');
    if (!knob) {
      knob = makeNode(node, 'Knob', h - 11, h - 11);
      const g = knob.addComponent(Graphics);
      g.fillColor = COLORS.white;
      g.circle(0, 0, (h - 11) / 2);
      g.fill();
    }
    knob.setPosition(on ? w / 2 - (h - 11) / 2 - 4 : -w / 2 + (h - 11) / 2 + 4, 0);
  }

  private buildVersionRow(list: Node, y: number): void {
    const rowNode = makeNode(list, 'Row_row-version', ROW_W, ROW_H);
    rowNode.setPosition(0, y);

    // 紫色星标 chip
    const chip = makeNode(rowNode, 'Chip', CHIP, CHIP);
    chip.setPosition(-ROW_W / 2 + PAD_L + CHIP / 2, 0);
    const cg = chip.addComponent(Graphics);
    cg.fillColor = hexColor(S.rowVersion.chip ?? '#C09CF6');
    cg.roundRect(-CHIP / 2, -CHIP / 2, CHIP, CHIP, 14);
    cg.fill();
    const star = makeNode(chip, 'Star', 26, 26);
    const sg = star.addComponent(Graphics);
    sg.fillColor = COLORS.white;
    const R = 12;
    const r = 5.2;
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const rad = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? R : r;
      pts.push(Math.cos(rad) * rr, Math.sin(rad) * rr);
    }
    sg.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) sg.lineTo(pts[i], pts[i + 1]);
    sg.close();
    sg.fill();

    const vk = addLabel(rowNode, 'VersionKey', S.rowVersion.text ?? '版本号', {
      fontSize: 17, color: COLORS.ink, width: 150, height: ROW_H, align: HorizontalTextAlignment.LEFT,
    });
    this.pinLabel(vk, 150, ROW_H);
    vk.node.setPosition(-ROW_W / 2 + PAD_L + CHIP + 14 + 75, 0);

    addLabel(rowNode, 'VersionVal', 'v1.0.0', {
      fontSize: S.versionValue.font ?? 18, color: COLORS.ink, width: S.versionValue.w, height: ROW_H,
      align: HorizontalTextAlignment.RIGHT,
    }).node.setPosition((S.versionValue.x + S.versionValue.w / 2) - (S.rowVersion.x + ROW_W / 2), 0);
  }
}
