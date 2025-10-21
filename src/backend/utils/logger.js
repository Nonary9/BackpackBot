// Logger simples para o bot
class Logger {
  static levels = {
    DEBUG: 0,
    INFO: 1,
    WARN: 2,
    ERROR: 3,
  };

  static currentLevel = Logger.levels.DEBUG; // Padrão: DEBUG (para debug)

  static setLevel(level) {
    this.currentLevel = this.levels[level] || this.levels.INFO;
  }

  static formatMessage(level, ...args) {
    const timestamp = new Date().toISOString();
    const levelStr = `[${level}]`.padEnd(7);
    return `[${timestamp}] ${levelStr}`;
  }

  static debug(...args) {
    if (this.currentLevel <= this.levels.DEBUG) {
      console.log(this.formatMessage("DEBUG"), ...args);
    }
  }

  static info(...args) {
    if (this.currentLevel <= this.levels.INFO) {
      console.log(this.formatMessage("INFO"), ...args);
    }
  }

  static warn(...args) {
    if (this.currentLevel <= this.levels.WARN) {
      console.warn(this.formatMessage("WARN"), ...args);
    }
  }

  static error(...args) {
    if (this.currentLevel <= this.levels.ERROR) {
      console.error(this.formatMessage("ERROR"), ...args);
    }
  }

  // Método infoOnce - por enquanto funciona como info normal
  // (pode ser melhorado futuramente com cache de mensagens)
  static infoOnce(key, ...args) {
    this.info(...args);
  }
}

export default Logger;
