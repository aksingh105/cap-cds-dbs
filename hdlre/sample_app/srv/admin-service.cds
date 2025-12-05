using { bookshop } from '../db/schema';

/**
 * Admin Service - Administrative operations for managing the bookshop
 */
service AdminService @(path: '/admin') {
  
  /**
   * Books management with full access
   */
  entity Books as projection on bookshop.Books;

  /**
   * Authors management
   */
  entity Authors as projection on bookshop.Authors;

  /**
   * Genres management
   */
  entity Genres as projection on bookshop.Genres;

  /**
   * Orders management
   */
  entity Orders as projection on bookshop.Orders;

  /**
   * Order items management
   */
  entity OrderItems as projection on bookshop.OrderItems;
}
