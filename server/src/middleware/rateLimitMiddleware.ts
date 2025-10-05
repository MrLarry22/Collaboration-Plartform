import { Request, Response, NextFunction } from 'express';

interface RateLimitStore {
  [key: string]: {
    count: number;
    resetTime: number;
  };
}

class RateLimiter {
  private store: RateLimitStore = {};
  private windowMs: number;
  private maxRequests: number;

  constructor(windowMs: number = 15 * 60 * 1000, maxRequests: number = 100) {
    this.windowMs = windowMs; // 15 minutes default
    this.maxRequests = maxRequests; // 100 requests per window default
    
    // Cleanup expired entries every 5 minutes
    setInterval(() => {
      this.cleanup();
    }, 5 * 60 * 1000);
  }

  private cleanup(): void {
    const now = Date.now();
    Object.keys(this.store).forEach(key => {
      if (this.store[key].resetTime < now) {
        delete this.store[key];
      }
    });
  }

  private getKey(req: Request): string {
    // Use IP address as the key, but in production you might want to use user ID for authenticated requests
    return req.ip || req.connection.remoteAddress || 'unknown';
  }

  public middleware = (req: Request, res: Response, next: NextFunction): void => {
    const key = this.getKey(req);
    const now = Date.now();
    
    // Initialize or get existing record
    if (!this.store[key] || this.store[key].resetTime < now) {
      this.store[key] = {
        count: 1,
        resetTime: now + this.windowMs
      };
    } else {
      this.store[key].count++;
    }

    const { count, resetTime } = this.store[key];

    // Set rate limit headers
    res.set({
      'X-RateLimit-Limit': this.maxRequests.toString(),
      'X-RateLimit-Remaining': Math.max(0, this.maxRequests - count).toString(),
      'X-RateLimit-Reset': new Date(resetTime).toISOString()
    });

    // Check if limit exceeded
    if (count > this.maxRequests) {
      res.status(429).json({
        error: 'Too Many Requests',
        message: `Rate limit exceeded. Try again in ${Math.ceil((resetTime - now) / 1000)} seconds.`,
        retryAfter: Math.ceil((resetTime - now) / 1000)
      });
      return;
    }

    next();
  };
}

// Create different rate limiters for different endpoints
const generalLimiter = new RateLimiter(15 * 60 * 1000, 100); // 100 requests per 15 minutes
const authLimiter = new RateLimiter(15 * 60 * 1000, 10); // 10 auth requests per 15 minutes
const uploadLimiter = new RateLimiter(60 * 60 * 1000, 20); // 20 uploads per hour

export const rateLimitMiddleware = generalLimiter.middleware;
export const authRateLimitMiddleware = authLimiter.middleware;
export const uploadRateLimitMiddleware = uploadLimiter.middleware;
