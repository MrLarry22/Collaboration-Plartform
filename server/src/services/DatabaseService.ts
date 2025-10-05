import sql from 'mssql';

export interface DatabaseConfig {
  server: string;
  database: string;
  user: string;
  password: string;
  options: {
    encrypt: boolean;
    trustServerCertificate: boolean;
  };
  pool: {
    max: number;
    min: number;
    idleTimeoutMillis: number;
  };
}

export class DatabaseService {
  private pool: sql.ConnectionPool | null = null;
  private config: DatabaseConfig;

  constructor() {
    this.config = {
      server: process.env.DB_SERVER || 'localhost',
      database: process.env.DB_NAME || 'collaboration_db',
      user: process.env.DB_USER || 'sa',
      password: process.env.DB_PASSWORD || 'password',
      options: {
        encrypt: true,
        trustServerCertificate: true
      },
      pool: {
        max: 20,
        min: 0,
        idleTimeoutMillis: 30000
      }
    };
  }

  async initialize(): Promise<void> {
    try {
      this.pool = new sql.ConnectionPool(this.config);
      await this.pool.connect();
      
      // Create tables if they don't exist
      await this.createTables();
      
      console.log('Database service initialized successfully');
    } catch (error) {
      console.error('Failed to initialize database service:', error);
      throw error;
    }
  }

  async createTables(): Promise<void> {
    if (!this.pool) {
      throw new Error('Database not initialized');
    }

    const request = this.pool.request();

    // Users table
    await request.query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Users' AND xtype='U')
      CREATE TABLE Users (
        Id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        AzureAdId NVARCHAR(255) UNIQUE NOT NULL,
        Email NVARCHAR(255) NOT NULL,
        DisplayName NVARCHAR(255) NOT NULL,
        ProfilePicture NVARCHAR(MAX),
        IsActive BIT DEFAULT 1,
        CreatedAt DATETIME2 DEFAULT GETUTCDATE(),
        UpdatedAt DATETIME2 DEFAULT GETUTCDATE()
      )
    `);

    // Rooms table
    await request.query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Rooms' AND xtype='U')
      CREATE TABLE Rooms (
        Id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        Name NVARCHAR(255) NOT NULL,
        Description NVARCHAR(MAX),
        CreatedBy UNIQUEIDENTIFIER NOT NULL,
        IsPrivate BIT DEFAULT 0,
        CreatedAt DATETIME2 DEFAULT GETUTCDATE(),
        UpdatedAt DATETIME2 DEFAULT GETUTCDATE(),
        FOREIGN KEY (CreatedBy) REFERENCES Users(Id)
      )
    `);

    // Messages table
    await request.query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Messages' AND xtype='U')
      CREATE TABLE Messages (
        Id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        RoomId UNIQUEIDENTIFIER NOT NULL,
        SenderId UNIQUEIDENTIFIER NOT NULL,
        Content NVARCHAR(MAX) NOT NULL,
        MessageType NVARCHAR(50) DEFAULT 'text',
        IsDeleted BIT DEFAULT 0,
        CreatedAt DATETIME2 DEFAULT GETUTCDATE(),
        UpdatedAt DATETIME2 DEFAULT GETUTCDATE(),
        FOREIGN KEY (RoomId) REFERENCES Rooms(Id),
        FOREIGN KEY (SenderId) REFERENCES Users(Id)
      )
    `);

    // Files table
    await request.query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='Files' AND xtype='U')
      CREATE TABLE Files (
        Id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        RoomId UNIQUEIDENTIFIER NOT NULL,
        UploadedBy UNIQUEIDENTIFIER NOT NULL,
        FileName NVARCHAR(255) NOT NULL,
        FileSize BIGINT NOT NULL,
        FileType NVARCHAR(100) NOT NULL,
        FilePath NVARCHAR(MAX) NOT NULL,
        IsDeleted BIT DEFAULT 0,
        CreatedAt DATETIME2 DEFAULT GETUTCDATE(),
        FOREIGN KEY (RoomId) REFERENCES Rooms(Id),
        FOREIGN KEY (UploadedBy) REFERENCES Users(Id)
      )
    `);

    // RoomMembers table
    await request.query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='RoomMembers' AND xtype='U')
      CREATE TABLE RoomMembers (
        Id UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        RoomId UNIQUEIDENTIFIER NOT NULL,
        UserId UNIQUEIDENTIFIER NOT NULL,
        Role NVARCHAR(50) DEFAULT 'member',
        JoinedAt DATETIME2 DEFAULT GETUTCDATE(),
        FOREIGN KEY (RoomId) REFERENCES Rooms(Id),
        FOREIGN KEY (UserId) REFERENCES Users(Id),
        UNIQUE(RoomId, UserId)
      )
    `);

    console.log('Database tables created/verified successfully');
  }

  async getPool(): Promise<sql.ConnectionPool> {
    if (!this.pool) {
      throw new Error('Database not initialized');
    }
    return this.pool;
  }

  async executeQuery<T = any>(query: string, params?: any): Promise<sql.IResult<T>> {
    const pool = await this.getPool();
    const request = pool.request();

    if (params) {
      Object.keys(params).forEach(key => {
        request.input(key, params[key]);
      });
    }

    return await request.query(query);
  }

  async executeStoredProcedure<T = any>(
    procedureName: string, 
    params?: any
  ): Promise<sql.IResult<T>> {
    const pool = await this.getPool();
    const request = pool.request();

    if (params) {
      Object.keys(params).forEach(key => {
        request.input(key, params[key]);
      });
    }

    return await request.execute(procedureName);
  }

  async close(): Promise<void> {
    if (this.pool) {
      await this.pool.close();
      this.pool = null;
      console.log('Database connection closed');
    }
  }
}
