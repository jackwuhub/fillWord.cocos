import { _decorator, Component, Node, Label, Button, Graphics, Color, HorizontalTextAlignment, UITransform } from 'cc';
const { ccclass } = _decorator;
import { RES, COLORS } from '../../config/GameConfig';
import { SPEC, QA_STYLE } from '../../config/UISpec';
import { addSpriteAt, addSpriteCenterContain, addLabel, addPanel, makeNode, place, hexColor, HALF_H, wechatMenuCenterY } from '../UIUtil';
import { addRoundBtnBlock, addPlank } from '../UIBlocks';
import { pages } from '../PageManager';
import { state, Settings } from '../../core/GameState';
import { platform } from '../../platform/PlatformBridge';
import { audio } from '../../core/AudioManager';
import { showToast } from '../Toast';

const S = SPEC.settings;
const ROW_W = S.rowBgm.w;
const ROW_H = S.rowBgm.h;
const STYLE = QA_STYLE.settings;
const CHIP = STYLE.chip;
const PAD_L = STYLE.padL;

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
  { id: 'row-service', icon: RES.ui.serviceWhite, text: '联系客服', type: 'link', tag: '进入', row: S.rowService },
];

/** 设置页：音乐/音效/震动开关 + 客服，行高 73 */
@ccclass('SettingsPage')
export class SettingsPage extends Component {
  onShow(): void {
    this.build();
  }

  private build(): void {
    const root = this.node;
    for (const child of [...root.children]) { child.removeFromParent(); child.destroy(); }

    addSpriteAt(root, 'Bg', RES.ui.bgHome, 0, 0, S.bg.w, S.bg.h);

    const back = addRoundBtnBlock(root, 'BtnBack', S.btnBack, {
      icon: RES.ui.back,
      onClick: () => { audio.playSfx(RES.audio.click); pages.show('home'); },
    });

    const sign = this.buildSign(root);
    // 微信胶囊不在系统安全区内；返回按钮与木牌标题都按胶囊实测垂直中心对齐。
    const menuCenterY = wechatMenuCenterY() ?? S.btnBack.y + S.btnBack.h / 2;
    const headerCenter = HALF_H - menuCenterY;
    back.setPosition(back.position.x, headerCenter, back.position.z);
    sign.setPosition(sign.position.x, headerCenter, sign.position.z);

    const list = addPanel(root, 'List', S.listCard, COLORS.white, 22, {
      shadow: COLORS.line, shadowOffset: 4,
    });
    const listH = S.listCard.h;
    const topLocal = listH / 2 - (ROW_H / 2 + S.rowBgm.y - S.listCard.y);

    ROWS.forEach((row, i) => this.buildRow(list, row, topLocal - i * ROW_H, i < ROWS.length - 1));
  }

  /** 顶部悬挂木牌：木板 + 绳结 + 米色立体字 */
  private buildSign(root: Node): Node {
    return addPlank(root, 'Sign', S.sign, S.sign.text ?? '设置', {
      font: S.sign.font, color: COLORS.cream,
    });
  }

  private buildRow(list: Node, row: RowDef, y: number, divider: boolean): void {
    const rowNode = makeNode(list, 'Row_' + row.id, ROW_W, ROW_H);
    rowNode.setPosition(0, y);

    // 彩色圆角图标底 chip
    const chipColor = row.row.chip ? hexColor(row.row.chip) : COLORS.blue;
    const chip = makeNode(rowNode, 'Chip', CHIP, CHIP);
    chip.setPosition(-ROW_W / 2 + PAD_L + CHIP / 2, 0);
    const cg = chip.addComponent(Graphics);
    cg.fillColor = new Color(Math.round(chipColor.r * .7), Math.round(chipColor.g * .7), Math.round(chipColor.b * .7), 255);
    cg.roundRect(-CHIP / 2, -CHIP / 2 - 3, CHIP, CHIP, STYLE.chipRadius);
    cg.fill();
    cg.fillColor = chipColor;
    cg.roundRect(-CHIP / 2, -CHIP / 2, CHIP, CHIP, STYLE.chipRadius);
    cg.fill();
    cg.strokeColor = new Color(255, 255, 255, 160);
    cg.lineWidth = 1.5;
    cg.roundRect(-CHIP / 2 + 1, -CHIP / 2 + 1, CHIP - 2, CHIP - 2, 13);
    cg.stroke();
    addSpriteCenterContain(chip, 'Icon', row.icon, STYLE.icon, STYLE.icon);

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
    const pillW = STYLE.linkWidth;
    const pillH = STYLE.linkHeight;
    const pill = makeNode(row, 'LinkPill', pillW, pillH);
    const anchor = S.switchBgm;
    pill.setPosition((anchor.x + anchor.w / 2) - (S.rowBgm.x + ROW_W / 2), 0);
    const p = pill.addComponent(Graphics);
    p.fillColor = COLORS.blueDark;
    p.roundRect(-pillW / 2, -pillH / 2 - 3, pillW, pillH, pillH / 2);
    p.fill();
    p.fillColor = COLORS.blue;
    p.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
    p.fill();
    p.strokeColor = new Color(255, 255, 255, 170);
    p.lineWidth = 1.5;
    p.roundRect(-pillW / 2 + 1, -pillH / 2 + 1, pillW - 2, pillH - 2, pillH / 2);
    p.stroke();
    addLabel(pill, 'Link', tag, {
      fontSize: 16, color: COLORS.white, width: pillW, height: pillH,
    });

    const btn = row.addComponent(Button);
    btn.transition = Button.Transition.SCALE;
    row.on(Button.EventType.CLICK, () => {
      audio.playSfx(RES.audio.click);
      if (id === 'row-service') {
        platform.service(() => showToast(this.node.parent ?? this.node, '客服通道一期开放中'));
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
    track.strokeColor = on ? hexColor('#5CA92F') : hexColor('#B9B9BF');
    track.lineWidth = 1.5;
    track.roundRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2, h / 2);
    track.stroke();

    let knob = node.getChildByName('Knob');
    if (!knob) {
      knob = makeNode(node, 'Knob', h - 11, h - 11);
      const g = knob.addComponent(Graphics);
      g.fillColor = new Color(0, 0, 0, 45);
      g.circle(0, -2, (h - 11) / 2);
      g.fill();
      g.fillColor = COLORS.white;
      g.circle(0, 0, (h - 11) / 2);
      g.fill();
    }
    knob.setPosition(on ? w / 2 - (h - 11) / 2 - STYLE.knobInset : -w / 2 + (h - 11) / 2 + STYLE.knobInset, 0);
  }

}
